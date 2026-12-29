"""Opt-in local inference for the gateway's serialized scan worker."""
import logging
import os
from pathlib import Path
from time import monotonic

from fastapi import HTTPException
from PIL import Image, ImageStat

from analyze_food import FOOD_CLASS_DISPLAY_NAMES
from pawplate_inference import ConfidenceThresholds, InvalidImage, LocalClassifier, LocalModelError, MODEL_ID
from verify_ai_release import verify_bundle

LOG = logging.getLogger("uvicorn.error.pawplate.ai")
CLASSES = {"empty": "empty_bowl", "milk": "milk_bowl", "pate": "pate_wet_food_bowl", "stew": "stew_wet_food_bowl"}


def checked_crop(path):
    # Match the local encoder's center framing. Camera placement still needs sign-off.
    with Image.open(path) as image:
        if min(image.size) < 256 or max(image.size) > 1280:
            return None
        side = min(image.size)
        x, y = (image.width - side) // 2, (image.height - side) // 2
        crop = image.crop((x, y, x + side, y + side)).convert("RGB")
    light = ImageStat.Stat(crop.convert("L"))
    if not 15 <= light.mean[0] <= 240 or light.stddev[0] < 8:
        return None
    return crop


class DetectionProvider:
    def __init__(self, mode, results_dir):
        self.mode = mode
        self.results_dir = results_dir
        if mode == "shadow":
            self.thresholds = ConfidenceThresholds(.02, .04)
        elif mode in ("local_only", "hybrid") and os.getenv("PAWPLATE_AI_CALIBRATION") == "pawplate-m3-s0:center-v1":
            # Never promote the illustrative shadow margins by default.
            self.thresholds = ConfidenceThresholds(float(os.environ["PAWPLATE_AI_MEDIUM"]),
                                                   float(os.environ["PAWPLATE_AI_HIGH"]))
        else:
            raise ValueError("Unknown provider or missing calibration approval")
        bundle = Path(os.environ["PAWPLATE_AI_BUNDLE"])
        verify_bundle(bundle, metadata_only=True)
        self.local = LocalClassifier(bundle)

    def analyze(self, path, detection_id, deadline, fallback_policy):
        started = monotonic()
        try:
            crop = checked_crop(path)
            decision = self.local.classify(path, usable=crop is not None, thresholds=self.thresholds)
        except (InvalidImage, OSError, Image.DecompressionBombError) as error:
            raise HTTPException(500, "Invalid processed capture.") from error
        except LocalModelError as error:
            raise HTTPException(503, "Local classification unavailable.") from error

        label, confidence, model, source = "unclear", "low", MODEL_ID, "local"
        if self.mode == "shadow":
            source = "shadow"
            LOG.info("shadow id=%s reason=%s margin=%s", detection_id, decision.reason, decision.margin)
        elif crop is not None and decision.reason == "accepted":
            label, confidence = CLASSES[decision.label], decision.confidence
        elif crop is not None and decision.fallback_eligible and self.mode == "hybrid":
            from ai_fallback import fallback, SNAPSHOT
            answer = fallback(crop, detection_id, deadline, self.results_dir, fallback_policy)
            if answer:
                label, confidence = answer
                model, source = SNAPSHOT, "cloud"

        # Neither provider controls food presence, identifiers or the feed interlock.
        uncertain = label == "unclear"
        return source, {
            "food_class": label, "confidence": confidence, "uncertain": uncertain,
            "notes": "Contents could not be confirmed." if uncertain else "Bowl contents classified.",
            "display_name": FOOD_CLASS_DISPLAY_NAMES.get(label, "Unclear"),
            "food_present": not uncertain and label != "empty_bowl",
            "runtime_seconds": round(monotonic() - started, 3), "model_used": model, "image_filename": path.name,
        }
