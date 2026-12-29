"""In-process production route tests with no camera, UART, credentials or AI egress."""
import importlib.util
import os
import socket
import sys
import unittest
from time import monotonic
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from PIL import Image

BUNDLE = os.getenv("PAWPLATE_S0_TEST_BUNDLE")
ACTIVE = dict(PAWPLATE_AI_MODE="local_only", PAWPLATE_AI_CALIBRATION="pawplate-m3-s0:center-v1",
              PAWPLATE_AI_MEDIUM="0.03", PAWPLATE_AI_HIGH="0.06")


@unittest.skipUnless(importlib.util.find_spec("onnxruntime"), "install inference requirements")
class GatewayFixture(unittest.TestCase):
    def setUp(self):
        import pawplate_inference as ai
        self.ai = ai
        scratch = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.dict(os.environ, {"PYTHON_DOTENV_DISABLED": "1", "SystemRoot": os.getenv("SystemRoot", ""),
                                                 "PAWPLATE_AI_BUNDLE": BUNDLE or str(scratch)}, clear=True))
        self.enterContext(patch.object(Path, "home", return_value=scratch))
        # Windows asyncio creates a loopback socket pair for its event loop.
        connect = socket.socket.connect
        def isolated(sock, address):
            if isinstance(address, tuple) and address[0] not in ("127.0.0.1", "::1"):
                self.fail("unexpected network connection")
            return connect(sock, address)
        self.enterContext(patch.object(socket.socket, "connect", isolated))
        # Isolate module-level paths and flags from the Linux simulator suites.
        self.enterContext(patch.dict(sys.modules))
        for name in ("app", "image_processing", "camera_capture", "analyze_food"):
            sys.modules.pop(name, None)
        if sys.platform == "win32":
            sys.modules["termios"] = Mock()
        import app
        self.api = app
        self.photo = scratch / "photo.jpg"
        Image.effect_noise((640, 480), 55).convert("RGB").save(self.photo)
        self.camera = self.enterContext(patch.object(app, "capture_food_image", return_value=self.photo))
        self.legacy = self.enterContext(patch.object(app, "analyze_food_image", return_value={"legacy": True}))

    def scan(self, client):
        return client.post("/detect-food", json={"bowl_id": 2})

class DetectionTests(GatewayFixture):
    def test_existing_install_uses_previous_classifier(self):
        with TestClient(self.api.app) as client:
            self.assertEqual(client.get("/status").json()["food_detection"], "unavailable")
            os.environ["OPENAI_API_KEY"] = "fixture"
            self.assertEqual(client.get("/status").json()["food_detection"], "legacy")
            result = self.scan(client).json()
            self.assertEqual(result["analysis"], {"legacy": True})
            self.assertEqual(result["detection_source"], "legacy")

    def test_mode_is_read_only_and_source_survives_reload(self):
        import ai_detection
        import ai_fallback
        os.environ.update(ACTIVE)
        for mode in ("shadow", "local_only", "hybrid"):
            os.environ["PAWPLATE_AI_MODE"] = mode
            with (patch.object(ai_detection, "verify_bundle"), patch.object(ai_detection, "LocalClassifier") as init,
                  patch.object(ai_fallback, "fallback", return_value=("milk_bowl", "medium")),
                  TestClient(self.api.app) as client):
                init.return_value.classify.return_value = self.ai.LocalDecision("unclear", "low", (), .01, "low_margin")
                self.assertEqual(client.post("/detect-food", json={"ai_mode": "hybrid"}).status_code, 422)
                self.assertEqual(client.post("/status", json={"food_detection": "hybrid"}).status_code, 405)
                self.assertEqual(client.get("/status").json()["food_detection"], mode)
                result = self.scan(client).json()
                self.assertEqual(result["detection_source"], {"shadow": "shadow", "local_only": "local",
                                                             "hybrid": "cloud"}[mode])
                self.assertEqual(result["analysis"]["uncertain"], mode != "hybrid")
                self.assertEqual(client.get("/latest-detection").json(), result)
        self.assertEqual(self.camera.call_count, 3)

    def test_invalid_configuration_or_bundle_fails_closed_before_capture(self):
        for config in ({"PAWPLATE_AI_MODE": "unknown"}, {"PAWPLATE_AI_MODE": "local_only"},
                       dict(ACTIVE, PAWPLATE_AI_BUNDLE="missing"), dict(ACTIVE, PAWPLATE_AI_HIGH="nan")):
            with patch.dict(os.environ, config), TestClient(self.api.app) as client:
                status = client.get("/status").json()
                self.assertEqual(status["food_detection"], "unavailable")
                if config["PAWPLATE_AI_MODE"] == "local_only":
                    self.assertEqual(status["requested_food_detection"], "local_only")
                self.assertEqual(self.scan(client).status_code, 503)
                self.assertEqual(client.get("/latest-detection").status_code, 404)
                self.assertEqual(self.api.check_food_before_feed(2)[0], "unconfirmed")
        self.camera.assert_not_called()
        self.legacy.assert_not_called()

    @unittest.skipUnless(BUNDLE, "requires private test bundle")
    def test_hybrid_only_dispatches_a_usable_low_margin_scan(self):
        import ai_fallback
        os.environ.update(ACTIVE, PAWPLATE_AI_MODE="hybrid")
        with patch.object(self.ai.LocalClassifier, "classify") as classify, TestClient(self.api.app) as client:
            self.assertEqual(client.get("/status").json()["food_detection"], "hybrid")
            classify.return_value = self.ai.LocalDecision("unclear", "low", (), .01, "low_margin")
            denied = self.scan(client).json()
            self.assertEqual(denied["analysis"]["food_class"], "unclear")
            self.assertEqual(client.get("/latest-detection").json(), denied)
            with patch.object(ai_fallback, "fallback", return_value=("milk_bowl", "medium")) as dispatch:
                before = monotonic()
                result = self.scan(client).json()
                crop, key, deadline, directory, policy = dispatch.call_args.args
                self.assertIsNone(policy)
                self.assertEqual(crop.size, (480, 480))
                self.assertEqual(key, result["detection_id"])
                self.assertEqual(directory, self.api.RESULTS_DIR)
                self.assertTrue(before < deadline <= monotonic() + 90)
                self.assertEqual(result["analysis"]["model_used"], ai_fallback.SNAPSHOT)
                self.assertEqual(result["analysis"]["food_class"], "milk_bowl")
                self.assertEqual(client.get("/latest-detection").json(), result)
                classify.return_value = self.ai.LocalDecision("pate", "high", (), .09, "accepted")
                self.assertEqual(self.scan(client).json()["analysis"]["food_class"], "pate_wet_food_bowl")
                classify.side_effect = self.ai.LocalModelError("fault")
                self.assertEqual(self.scan(client).status_code, 503)
                classify.side_effect = self.ai.InvalidImage("corrupt")
                self.assertEqual(self.scan(client).status_code, 500)
                classify.side_effect = None
                for size, shade in (((640, 480), 0), ((640, 480), 255), ((128, 128), 100), ((640, 480), 100)):
                    Image.new("L", size, shade).save(self.photo)
                    self.assertEqual(self.api.check_food_before_feed(2)[0], "skipped")
                    self.assertFalse(classify.call_args.kwargs["usable"])
                dispatch.assert_called_once()
            self.legacy.assert_not_called()

    @unittest.skipUnless(BUNDLE, "requires private test bundle")
    def test_real_shadow_model_runs_once_per_scan_without_releasing_decision(self):
        os.environ["PAWPLATE_AI_MODE"] = "shadow"
        with patch.object(self.ai, "LocalClassifier", wraps=self.ai.LocalClassifier) as init, TestClient(self.api.app) as client:
            with self.assertLogs("uvicorn.error.pawplate.ai", level="INFO") as captured:
                result = self.scan(client).json()
                self.assertEqual(self.api.check_food_before_feed(2)[0], "skipped")
            self.assertIn("shadow", captured.output[0])
            self.assertNotIn("unusable_capture", captured.output[0])
            init.assert_called_once()
            self.assertEqual(result["analysis"]["food_class"], "unclear")
            self.assertNotIn("margin", str(result))
            self.assertFalse(result["analysis"]["food_present"])
            self.legacy.assert_not_called()

    @unittest.skipUnless(BUNDLE, "requires private test bundle")
    def test_mapping_abstention_latest_lock_and_failures(self):
        os.environ.update(ACTIVE)
        with patch.object(self.ai.LocalClassifier, "classify") as classify, TestClient(self.api.app) as client:
            for short, label in zip(self.ai.LABELS, ("empty_bowl", "milk_bowl", "pate_wet_food_bowl", "stew_wet_food_bowl")):
                classify.return_value = self.ai.LocalDecision(short, "medium", (), .035, "accepted")
                result = self.scan(client).json()
                self.assertEqual(set(result), {"success", "detection_id", "bowl_id", "captured_at", "completed_at",
                                               "total_runtime_seconds", "captured_image_filename",
                                               "processed_image_filename", "analysis", "detection_source"})
                self.assertEqual(result["bowl_id"], 2)
                analysis = result["analysis"]
                self.assertEqual(set(analysis), {"food_class", "confidence", "uncertain", "notes", "display_name",
                                                "food_present", "runtime_seconds", "model_used", "image_filename"})
                self.assertEqual(analysis["food_class"], label)
                self.assertEqual(analysis["food_present"], short != "empty")
                self.assertFalse(analysis["uncertain"])
                self.assertEqual(analysis["model_used"], self.ai.MODEL_ID)
                self.assertEqual(analysis["image_filename"], result["processed_image_filename"])
                self.assertEqual(classify.call_args.kwargs["thresholds"].medium, .03)
                if short == "empty":
                    self.assertEqual(self.api.check_food_before_feed(2)[0], "skipped")
                else:
                    self.assertIsNone(self.api.check_food_before_feed(2))
            classify.return_value = self.ai.LocalDecision("unclear", "low", (), .01, "low_margin")
            latest = self.scan(client).json()
            self.assertTrue(latest["success"])
            self.assertTrue(latest["analysis"]["uncertain"])
            self.assertFalse(latest["analysis"]["food_present"])
            with self.api.detection_lock:
                self.assertEqual(self.scan(client).status_code, 409)
            classify.side_effect = self.ai.LocalModelError("private failure")
            fault = self.scan(client)
            self.assertEqual(fault.status_code, 503)
            self.assertNotIn("private failure", fault.text)
            self.assertEqual(self.api.check_food_before_feed(2)[0], "unconfirmed")
            self.camera.side_effect = FileNotFoundError()
            self.assertEqual(self.scan(client).status_code, 404)
            self.assertEqual(client.get("/latest-detection").json(), latest)
            self.assertFalse(self.api.scanning.is_set())
            self.legacy.assert_not_called()
