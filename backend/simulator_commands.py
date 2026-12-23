"""Execute feed requests that Supabase has durably claimed for this simulator."""

from base64 import b32encode
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException


class SimulatorCommands:
    def __init__(self, cloud, feeding):
        self.cloud = cloud
        self.feeding = feeding
        self.outcome = None

    def sync(self, bowls):
        self.publish_outcome()
        rows = self.cloud.request("rpc/claim_simulator_feed", {}, {
            "target_feeder": str(self.cloud.feeder_id),
        }, return_rows=True)
        if not rows:
            return
        row, = rows
        request_id = UUID(row["id"])
        bowl = next((position for position, bowl_id in bowls.items() if bowl_id == row["bowl_id"]), None)
        token = "r-" + b32encode(request_id.bytes).decode("ascii").rstrip("=").lower()

        if bowl is None:
            status, detail = "failed", "The requested bowl is unavailable."
        elif self.cloud.stopped.is_set():
            status, detail = "skipped", "The simulator stopped before starting the feed."
        else:
            try:
                result = self.feeding.start(token, bowl)
                status, detail = result["status"], result["detail"]
            except HTTPException as error:
                status, detail = "skipped", str(error.detail)
            except Exception:
                status, detail = "unconfirmed", "The simulator could not confirm the feed."

        self.outcome = (str(request_id), {
            "status": status if status != "running" else "unconfirmed",
            "detail": detail,
            "finished_at": datetime.now(timezone.utc).isoformat(),
        })
        self.publish_outcome()

    def publish_outcome(self):
        if self.outcome is not None:
            self.cloud.outbox.record_outcome(*self.outcome)
            self.outcome = None
        self.cloud.publish_outcomes()
