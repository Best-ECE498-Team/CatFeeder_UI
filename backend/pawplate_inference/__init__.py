"""CPU-only inference with PawPlate's pinned MobileCLIP-S0 FP32 bundle."""

from dataclasses import dataclass
from hashlib import file_digest
from math import isfinite
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps


LABELS = ("empty", "milk", "pate", "stew")
MODEL_ID = "mobileclip-s0-fp32-tip"
ARTIFACT_SHA256 = {
    "fp32.onnx": "e88ca7644938e73818b360c0a5594528cc1c9e953a92e2f26a5d8866d28d1fa7",
    "heads.npz": "5619146a0140dab6c4a67212a62c32278f790239ab59ca59715e035ffb7840f7",
}


class LocalModelError(RuntimeError):
    """The local model is unavailable or execution produced an invalid result."""


class InvalidImage(ValueError):
    """The backend's processed capture could not be decoded."""


@dataclass(frozen=True)
class ConfidenceThresholds:
    medium: float
    high: float

    def __post_init__(self):
        if not (isfinite(self.medium) and isfinite(self.high) and 0 < self.medium < self.high):
            raise ValueError("Expected finite thresholds with 0 < medium < high")


@dataclass(frozen=True)
class LocalDecision:
    label: str
    confidence: str
    scores: tuple[float, ...]
    margin: float | None
    reason: str

    @property
    def fallback_eligible(self) -> bool:
        # The backend still needs consent, a budget reservation, and time to dispatch.
        return self.reason == "low_margin"


def _pixels(image_path):
    try:
        with Image.open(image_path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        raise InvalidImage("Could not decode the processed capture") from error

    width, height = image.size
    short = min(width, height)
    size = (256 * width // short, 256 * height // short)
    image = image.resize(size, Image.Resampling.BILINEAR)
    left, top = round((size[0] - 256) / 2), round((size[1] - 256) / 2)
    crop = image.crop((left, top, left + 256, top + 256))
    return (np.asarray(crop, dtype=np.float32).transpose(2, 0, 1)[None] / np.float32(255)).copy()


def _decision(scores, scale, thresholds):
    if scores.shape != (len(LABELS),) or not np.isfinite(scores).all():
        raise LocalModelError("Invalid Tip scores")
    first, second = np.argsort(scores)[-2:][::-1]
    margin = (float(scores[first]) - float(scores[second])) / scale
    values = tuple(scores.tolist())
    if margin < thresholds.medium:
        return LocalDecision("unclear", "low", values, margin, "low_margin")
    confidence = "high" if margin >= thresholds.high else "medium"
    return LocalDecision(LABELS[first], confidence, values, margin, "accepted")


class LocalClassifier:
    """Load the approved graph once from a read-only release directory."""

    def __init__(self, bundle_dir: str | Path):
        bundle = Path(bundle_dir)
        for filename, digest in ARTIFACT_SHA256.items():
            try:
                with (bundle / filename).open("rb") as stream:
                    actual = file_digest(stream, "sha256").hexdigest()
            except OSError as error:
                raise LocalModelError(f"Could not read local artifact {filename}") from error
            if actual != digest:
                raise LocalModelError(f"Local artifact checksum mismatch for {filename}")

        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        try:
            with np.load(bundle / "heads.npz", allow_pickle=False) as archive:
                self._state = {name: archive[name] for name in ("text", "keys", "values", "scale", "alpha", "beta")}
            self._session = ort.InferenceSession(
                str(bundle / "fp32.onnx"), options, providers=["CPUExecutionProvider"]
            )
        except Exception as error:
            raise LocalModelError("Could not initialize the local inference session") from error

    def classify(
        self, image_path: str | Path, *, usable: bool, thresholds: ConfidenceThresholds
    ) -> LocalDecision:
        """Classify one backend-owned crop. The caller supplies quality and threshold policy."""
        if type(usable) is not bool:
            raise TypeError("usable must be a boolean from the capture checks")
        if not usable:
            return LocalDecision("unclear", "low", (), None, "unusable_capture")

        pixels = _pixels(image_path)
        try:
            output = self._session.run(["features"], {"pixels": pixels})[0]
        except Exception as error:
            raise LocalModelError("Local encoder execution failed") from error
        if output.shape != (1, 512) or not np.isfinite(output).all():
            raise LocalModelError("Invalid local encoder features")
        magnitude = np.linalg.norm(output, axis=-1, keepdims=True)
        if not np.isfinite(magnitude).all() or (magnitude <= 0).any():
            raise LocalModelError("Invalid local encoder feature norm")
        query = output / magnitude
        state = self._state
        # Match the archived FP32 scoring order before applying the routing thresholds.
        affinity = np.exp(((query @ state["keys"].T) - 1) * state["beta"])
        scores = (query @ state["text"] + state["alpha"] * (affinity @ state["values"])) * state["scale"]
        return _decision(scores[0], float(state["scale"]), thresholds)
