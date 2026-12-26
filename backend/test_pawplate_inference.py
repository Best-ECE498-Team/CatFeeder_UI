import importlib.util
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless


HAS_RUNTIME = all(importlib.util.find_spec(module) for module in ("numpy", "onnxruntime", "PIL"))
BUNDLE = os.environ.get("PAWPLATE_S0_TEST_BUNDLE")


@skipUnless(HAS_RUNTIME, "install the PawPlate inference requirements")
class LocalInferenceTest(TestCase):
    def test_thresholds_route_low_margin_and_ties_to_unclear(self):
        import numpy as np

        from pawplate_inference import ConfidenceThresholds, _decision

        thresholds = ConfidenceThresholds(medium=0.02, high=0.04)
        for margin, label, confidence in [
            (0.0, "unclear", "low"),
            (0.019, "unclear", "low"),
            (0.02, "milk", "medium"),
            (0.04, "milk", "high"),
        ]:
            with self.subTest(margin=margin):
                result = _decision(np.array([0.0, margin, -1.0, -1.0]), 1.0, thresholds)
                self.assertEqual((result.label, result.confidence), (label, confidence))
                self.assertEqual(result.fallback_eligible, label == "unclear")

    def test_invalid_thresholds_and_non_finite_scores_fail(self):
        import numpy as np

        from pawplate_inference import ConfidenceThresholds, LocalModelError, _decision

        with self.assertRaises(ValueError):
            ConfidenceThresholds(medium=0.04, high=0.02)
        with self.assertRaises(ValueError):
            ConfidenceThresholds(medium=0.02, high=float("inf"))
        with self.assertRaises(LocalModelError):
            _decision(np.array([np.nan, 0, 0, 0]), 1.0, ConfidenceThresholds(0.02, 0.04))

    def test_missing_or_altered_bundle_raises_readiness_error(self):
        from pawplate_inference import LocalClassifier, LocalModelError

        with TemporaryDirectory() as scratch:
            bundle = Path(scratch)
            with self.assertRaises(LocalModelError):
                LocalClassifier(bundle)
            (bundle / "fp32.onnx").write_bytes(b"not an approved graph")
            with self.assertRaisesRegex(LocalModelError, "checksum"):
                LocalClassifier(bundle)

    @skipUnless(BUNDLE, "set PAWPLATE_S0_TEST_BUNDLE to the pinned bundle for the real model smoke test")
    def test_real_bundle_handles_image_and_unusable_capture(self):
        from PIL import Image

        from pawplate_inference import ConfidenceThresholds, InvalidImage, LABELS, LocalClassifier

        classifier = LocalClassifier(BUNDLE)
        thresholds = ConfidenceThresholds(0.02, 0.04)
        with TemporaryDirectory() as scratch:
            path = Path(scratch) / "capture.jpg"
            unusable = classifier.classify(path, usable=False, thresholds=thresholds)
            self.assertEqual(unusable.label, "unclear")
            self.assertFalse(unusable.fallback_eligible)
            with self.assertRaises(InvalidImage):
                classifier.classify(path, usable=True, thresholds=thresholds)
            path.write_bytes(b"not a JPEG")
            with self.assertRaises(InvalidImage):
                classifier.classify(path, usable=True, thresholds=thresholds)
            Image.new("RGB", (64, 48), (79, 110, 155)).save(path)
            result = classifier.classify(path, usable=True, thresholds=thresholds)
            self.assertEqual(len(result.scores), len(LABELS))
            self.assertIn(result.label, (*LABELS, "unclear"))
            self.assertEqual(result, classifier.classify(path, usable=True, thresholds=thresholds))
