"""Send one batch of claimed PawPlate notifications from a server process."""
import json
import os
import re
from http.client import HTTPSConnection


MESSAGES = {
    "feeding_completed": "Feeding completed",
    "feeding_failed": "Feeding needs attention",
    "temperature_faults": "Feeder warning",
    "connection_power": "Feeder connection or power warning",
}
EXPO_TOKEN = re.compile(r"(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,200}\]")


def post_json(host, path, body, headers):
    connection = HTTPSConnection(host, timeout=8)
    try:
        connection.request("POST", path, json.dumps(body), {"Content-Type": "application/json", **headers})
        response = connection.getresponse()
        if not 200 <= response.status < 300:
            raise RuntimeError(f"Notification endpoint returned HTTP {response.status}")
        return json.load(response)
    finally:
        connection.close()


def dispatch(project_url, key, expo_access_token="", post=post_json):
    project = re.fullmatch(r"https://([a-z0-9]+\.supabase\.co)/?", project_url)
    if not project or not re.fullmatch(r"sb_secret_[A-Za-z0-9_-]+", key):
        raise ValueError("Configure the notification worker with a hosted Supabase URL and server key")
    claimed = post(project[1], "/rest/v1/rpc/claim_pawplate_notifications", {}, {"apikey": key})
    if not isinstance(claimed, list) or len(claimed) > 50:
        raise RuntimeError("Notification claim returned an invalid batch")
    messages = []
    for entry in claimed:
        if not isinstance(entry, dict):
            continue
        token, category = entry.get("token"), entry.get("category")
        if not isinstance(token, str) or not EXPO_TOKEN.fullmatch(token) or not isinstance(category, str) or category not in MESSAGES:
            continue
        messages.append({"to": token, "title": MESSAGES[category], "body": "Open PawPlate for details.",
                         "channelId": "pawplate", "ttl": 900})
    if not messages:
        return 0, 0
    headers = {"Authorization": f"Bearer {expo_access_token}"} if expo_access_token else {}
    response = post("exp.host", "/--/api/v2/push/send", messages, headers)
    tickets = response.get("data") if isinstance(response, dict) else None
    if not isinstance(tickets, list) or len(tickets) != len(messages):
        raise RuntimeError("Expo returned an invalid ticket batch")
    sent = sum(isinstance(ticket, dict) and ticket.get("status") == "ok" for ticket in tickets)
    return sent, len(messages) - sent


if __name__ == "__main__":
    accepted, rejected = dispatch(
        os.getenv("PAWPLATE_PUSH_SUPABASE_URL", ""),
        os.getenv("PAWPLATE_PUSH_SUPABASE_SECRET_KEY", ""),
        os.getenv("PAWPLATE_EXPO_PUSH_ACCESS_TOKEN", ""),
    )
    print(f"Expo tickets accepted: {accepted}; rejected: {rejected}")
    raise SystemExit(bool(rejected))
