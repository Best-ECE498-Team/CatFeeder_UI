"""Publish simulator data to the existing Supabase Data API."""

import json
import logging
import os
import re
import sqlite3
from http.client import HTTPSConnection, HTTPException
from threading import Event, Thread
from urllib.parse import urlencode
from uuid import UUID, uuid5

from simulator_outbox import SimulatorOutbox

INTERVAL_SECONDS = 5
SETTINGS = ("PAWPLATE_SIM_SUPABASE_URL", "PAWPLATE_SIM_SUPABASE_SECRET_KEY", "PAWPLATE_SIM_SUPABASE_FEEDER_ID")
logger = logging.getLogger(__name__)

def validate_cloud_bind(host):
    if host not in ("127.0.0.1", "::1") and any(os.getenv(name, "").strip() for name in SETTINGS):
        raise ValueError("Cloud-backed simulator HTTP routes require a loopback bind. Remote users connect through Supabase.")


class CloudSyncError(Exception):
    pass


class SimulatorCloudSync:
    @classmethod
    def from_environment(cls, results, status):
        settings = [os.getenv(name, "").strip() for name in SETTINGS]
        if not any(settings):
            return None
        url, key, feeder_id = settings
        host = re.fullmatch(r"https://([a-z0-9]+\.supabase\.co)/?", url)
        if not host or not key.startswith("sb_secret_") or not feeder_id:
            raise ValueError("Configure the simulator Supabase URL, server secret key, and development feeder ID together")
        return cls(host[1], key, UUID(feeder_id), results, status)

    def __init__(self, host, key, feeder_id, results, status):
        self.host = host
        self.key = key
        self.feeder_id = feeder_id
        self.results = results
        self.status = status
        self.outbox = SimulatorOutbox(results, f"{host}/{feeder_id}")
        self.sent = {results / name for name in self.outbox.delivered_scans()}
        self.commands = None
        self.stopped = Event()
        self.thread = Thread(target=self.run, name="simulator-cloud-sync", daemon=True)

    def start(self):
        self.thread.start()

    def stop(self):
        self.stopped.set()
        self.thread.join()

    def request(self, table, query, row=None, *, resolution="ignore-duplicates", method=None, return_rows=False):
        connection = HTTPSConnection(self.host, timeout=3)
        headers = {"apikey": self.key, "Accept": "application/json"}
        method = method or ("GET" if row is None else "POST")
        body = None
        if row is not None:
            body = json.dumps(row, allow_nan=False)
            headers["Content-Type"] = "application/json"
            if not return_rows:
                headers["Prefer"] = f"resolution={resolution},return=minimal" if method == "POST" else "return=minimal"
        try:
            connection.request(method, f"/rest/v1/{table}?{urlencode(query)}", body, headers)
            response = connection.getresponse()
            if not 200 <= response.status < 300:
                raise CloudSyncError(f"{method} {table} returned HTTP {response.status}")
            return json.load(response) if method == "GET" or return_rows else None
        except (OSError, HTTPException, ValueError) as error:
            raise CloudSyncError(f"{method} {table} failed ({type(error).__name__})") from None
        finally:
            connection.close()

    def run(self):
        while not self.stopped.is_set():
            try:
                self.sync()
            except (CloudSyncError, sqlite3.Error) as error:
                logger.warning("Simulator cloud sync will retry. %s", error)
            self.stopped.wait(INTERVAL_SECONDS)

    def sync(self):
        feeder_id = str(self.feeder_id)
        feeders = self.request("feeders", {
            "id": f"eq.{feeder_id}", "is_development": "eq.true", "select": "id,bowls(id,position)",
        })
        if not isinstance(feeders, list) or len(feeders) != 1 or feeders[0].get("id") != feeder_id:
            raise CloudSyncError("Configured development feeder is unavailable")
        bowls = {bowl["position"]: bowl["id"] for bowl in feeders[0]["bowls"]}
        if set(bowls) != {1, 2, 3}:
            raise CloudSyncError("Development feeder must have bowls at positions 1, 2, and 3")
        if self.stopped.is_set():
            return
        try:
            if self.commands is not None:
                self.commands.sync(bowls)
            else:
                self.publish_outcomes()
        except (CloudSyncError, sqlite3.Error) as error:
            logger.warning("Simulator command sync will retry. %s", error)

        status = self.status()
        self.request("feeder_events", {"on_conflict": "id"}, {
            "id": str(uuid5(self.feeder_id, "simulator_status")),
            "feeder_id": feeder_id,
            "event_type": "simulator_status",
            "status": "info",
            "occurred_at": status["timestamp"],
            "details": json.dumps({key: status[key] for key in (
                "connected", "detection_in_progress", "latest_detection_available", "hardware", "fault_monitor",
            ) if key in status}, allow_nan=False),
        }, resolution="merge-duplicates")

        for path in sorted(self.results.glob("classification_*.json")):
            if self.stopped.is_set():
                break
            if path in self.sent:
                continue
            try:
                result = json.loads(path.read_text(encoding="utf-8"))
                if not isinstance(result, dict) or result.get("detection_source") != "simulator" or result.get("success") is not True:
                    self.sent.add(path)
                    continue
                self.publish_detection(result, bowls)
                self.outbox.delivered(path.name)
                self.sent.add(path)
            except (OSError, ValueError, TypeError, KeyError, CloudSyncError, sqlite3.Error) as error:
                logger.warning("Simulator detection sync will retry (%s).", type(error).__name__)

    def publish_outcomes(self):
        for request_id, result in self.outbox.pending_outcomes():
            self.request("simulator_feed_requests", {
                "id": f"eq.{request_id}", "feeder_id": f"eq.{self.feeder_id}", "status": "in.(running,unconfirmed)",
            }, result, method="PATCH")
            self.outbox.delivered_outcome(request_id)

    def publish_detection(self, result, bowls):
        source_id = str(UUID(result["detection_id"]))
        feeder_id = str(self.feeder_id)
        bowl_id = bowls[result["bowl_id"]]
        analysis = result["analysis"]
        self.request("food_detections", {"on_conflict": "id"}, {
            "id": str(uuid5(self.feeder_id, f"detection:{source_id}")),
            "feeder_id": feeder_id,
            "bowl_id": bowl_id,
            "source_detection_id": source_id,
            "success": True,
            "captured_at": result["captured_at"],
            "completed_at": result["completed_at"],
            "food_class": analysis["food_class"],
            "confidence": analysis["confidence"],
            "notes": analysis["notes"],
            "uncertain": analysis["uncertain"],
            "food_present": analysis["food_present"],
            "display_name": analysis["food_class"].replace("_", " "),
            "total_runtime_seconds": result["total_runtime_seconds"],
        })
        self.request("feeder_events", {"on_conflict": "id"}, {
            "id": str(uuid5(self.feeder_id, f"scan_event:{source_id}")),
            "feeder_id": feeder_id,
            "bowl_id": bowl_id,
            "event_type": "simulator_detection",
            "status": "warning" if analysis["uncertain"] else "success",
            "occurred_at": result["captured_at"],
            "details": json.dumps({
                "source_detection_id": source_id, "position": result["bowl_id"],
                "food_class": analysis["food_class"], "confidence": analysis["confidence"],
            }),
        })
