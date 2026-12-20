import unittest

from simulated_detection import validate
from test_manual_feeding import api, feed


class IntegratedDetectionTests(unittest.TestCase):
    def test_sequential_scan_and_latest_per_bowl(self):
        with api("healthy") as client:
            self.assertEqual(client.get("/status").json()["food_detection"], "simulator")
            self.assertEqual(client.get("/simulator/detections").json(), [])
            scan = client.post("/simulator/detect-all")
            self.assertEqual(scan.status_code, 200, scan.text)
            batch = scan.json()
            self.assertEqual(batch["errors"], {})
            results = batch["detections"]
            self.assertEqual([(item["bowl_id"], item["analysis"]["food_class"]) for item in results],
                             [(1, "pate_wet_food_bowl"), (2, "stew_wet_food_bowl"), (3, "milk_bowl")])
            for item in results:
                self.assertTrue(item["analysis"]["food_present"])
                self.assertEqual(item["bowl_position_source"], "simulator")
                self.assertEqual(item["detection_source"], "simulator")
                self.assertRegex(item["processed_image_filename"], r"_crop\.ppm$")
            self.assertEqual(client.get("/simulator/detections").json(), results)
            self.assertEqual(client.get("/latest-detection").json(), results[-1])
            self.assertEqual(client.post("/detect-food", json={"bowl_id": 4}).status_code, 422)

    def test_partial_batch_retains_an_older_result(self):
        with api("healthy", "position-faults") as client:
            batch = client.post("/simulator/detect-all").json()
            older, = batch["detections"]
            self.assertEqual(older["bowl_id"], 1)
            self.assertEqual(set(batch["errors"]), {"2", "3"})
            self.assertEqual(client.post("/detect-food", json={"bowl_id": 1}).status_code, 503)
            self.assertEqual(client.get("/simulator/detections").json(), [older])
            self.assertEqual(client.get("/latest-detection").json(), older)
            self.assertEqual(feed(client, "position-lost", 2).json()["status"], "unconfirmed")

    def test_empty_and_unclear_preflight_skip_feeding(self):
        for scenario, expected in (("empty", "empty_bowl"), ("unclear", "unclear")):
            with self.subTest(scenario=scenario), api("heat-fault", scenario) as client:
                result = feed(client, "feed-stopped", 2).json()
                self.assertEqual(result["status"], "skipped")
                stored = client.get("/latest-detection").json()
                self.assertEqual(stored["bowl_id"], 2)
                self.assertFalse(stored["analysis"]["food_present"])
                self.assertEqual(stored["analysis"]["food_class"], expected)

    def test_classifier_validation_falls_back_to_unclear(self):
        for result in (None, {"food_class": "other", "confidence": "high", "notes": "wrong"},
                       {"food_class": "milk_bowl", "confidence": "low", "notes": "uncertain"},
                       {"food_class": "empty_bowl", "confidence": "high"}):
            self.assertEqual(validate(result)["food_class"], "unclear")
            self.assertTrue(validate(result)["uncertain"])
