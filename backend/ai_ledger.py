"""One private gateway ledger. Existing unowned charges count toward caps only."""
import json
import sqlite3
from contextlib import closing, contextmanager
from time import time

from fastapi import HTTPException


@contextmanager
def ledger(directory, *, existing=False):
    path = directory / "ai-spend.sqlite3"
    if existing:
        # A lost mount must not reset revocations or accounting.
        with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, timeout=.5)) as db:
            yield db
        return
    with closing(sqlite3.connect(path, timeout=.5)) as db:
        with db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("""CREATE TABLE IF NOT EXISTS spend (
                purpose TEXT, id TEXT, at REAL, cost INTEGER, halted INTEGER DEFAULT 0,
                PRIMARY KEY(purpose, id))""")
            fields = {row[1] for row in db.execute("PRAGMA table_info(spend)")}
            for name, kind in (("owner", "TEXT"), ("feeder", "TEXT"), ("settled", "INTEGER DEFAULT 0")):
                if name not in fields:
                    db.execute(f"ALTER TABLE spend ADD COLUMN {name} {kind}")
            db.execute("""CREATE TABLE IF NOT EXISTS permissions (
                owner TEXT, feeder TEXT, revision INTEGER, enabled INTEGER, grants TEXT,
                PRIMARY KEY(owner,feeder))""")
        yield db


def permissions(db, owner, feeder):
    row = db.execute("SELECT revision, enabled, grants FROM permissions WHERE owner=? AND feeder=?",
                     (owner, feeder)).fetchone()
    return (row[0], bool(row[1]), json.loads(row[2])) if row else (0, False, {})


def save(db, owner, feeder, revision, enabled, grants):
    with db:
        db.execute("BEGIN IMMEDIATE")
        if permissions(db, owner, feeder)[0] != revision:
            raise HTTPException(409, "Permissions changed. Refresh before saving.")
        db.execute("INSERT OR REPLACE INTO permissions VALUES(?,?,?,?,?)",
                   (owner, feeder, revision + 1, enabled, json.dumps(grants)))


def capacity(db, policy, purpose, amount):
    for scope, budget, rpm in ((None, policy.global_limit_nano, policy.global_rpm),
                               (purpose, policy.limit_nano, policy.rpm)):
        spent, count, halted = db.execute("""
            SELECT coalesce(sum(cost), 0), count(*) FILTER (WHERE at >= ?), max(halted)
            FROM spend WHERE ? IS NULL OR purpose = ?""", (time() - 60, scope, scope)).fetchone()
        if halted:
            return "halted"
        if spent + amount > budget:
            return "exhausted"
        if count >= rpm:
            return "rate_limited"
    return "ready"


def allowed_revision(db, policy, purpose):
    revision, enabled, grants = permissions(db, policy.owner_id, policy.opt_in_for)
    return revision if enabled and grants.get(purpose) is True else None


def reserve(db, policy, key, amount, purpose):
    with db:
        db.execute("BEGIN IMMEDIATE")
        revision = allowed_revision(db, policy, purpose)
        if not revision or capacity(db, policy, purpose, amount) != "ready":
            return None
        added = db.execute("INSERT OR IGNORE INTO spend(purpose,id,at,cost,owner,feeder) VALUES (?,?,?,?,?,?)",
                           (purpose, key, time(), amount, policy.owner_id, policy.opt_in_for))
        return revision if added.rowcount else None
