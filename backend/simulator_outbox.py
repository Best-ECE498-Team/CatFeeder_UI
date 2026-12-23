"""Keep simulator cloud delivery receipts and confirmed outcomes on disk."""

import json
import sqlite3
from contextlib import contextmanager


class SimulatorOutbox:
    def __init__(self, directory, destination):
        self.path = directory / "cloud-sync.sqlite3"
        with self.connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS destination (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS delivered_scans (filename TEXT PRIMARY KEY NOT NULL);
                CREATE TABLE IF NOT EXISTS pending_outcomes (request_id TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL);
            """)
            db.execute("INSERT OR IGNORE INTO destination VALUES (1, ?)", (destination,))
            if db.execute("SELECT name FROM destination WHERE id = 1").fetchone()[0] != destination:
                raise ValueError("The simulator state directory belongs to a different Supabase feeder")

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path)
        try:
            with db:
                yield db
        finally:
            db.close()

    def delivered_scans(self):
        with self.connect() as db:
            return [name for name, in db.execute("SELECT filename FROM delivered_scans")]

    def delivered(self, filename):
        with self.connect() as db:
            db.execute("INSERT OR IGNORE INTO delivered_scans VALUES (?)", (filename,))

    def record_outcome(self, request_id, result):
        with self.connect() as db:
            db.execute("INSERT OR IGNORE INTO pending_outcomes VALUES (?, ?)", (request_id, json.dumps(result)))

    def pending_outcomes(self):
        with self.connect() as db:
            return [(request_id, json.loads(payload)) for request_id, payload in
                    db.execute("SELECT request_id, payload FROM pending_outcomes ORDER BY rowid")]

    def delivered_outcome(self, request_id):
        with self.connect() as db:
            db.execute("DELETE FROM pending_outcomes WHERE request_id = ?", (request_id,))
