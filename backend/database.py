"""
Shared MongoDB connection — used by all route modules.

Exports:
    get_db()  → pymongo.database.Database   (the project database)
    db        → same, but as a module-level reference for convenience
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv(dotenv_path=Path(__file__).parent / ".env")

MONGODB_URI = os.getenv("MONGODB_URI", "")

_client: MongoClient | None = None
db = None  # will be a pymongo Database once init'd


def _init():
    global _client, db
    if not MONGODB_URI:
        return
    _client = MongoClient(MONGODB_URI)
    # Use the database name from the URI (e.g. /netfit), default to 'pointers'
    db = _client.get_default_database("pointers")

    # ── Ensure indexes (idempotent) ──────────────────────────────
    db["users"].create_index("email", unique=True)
    db["profiles"].create_index("user_id", unique=True)
    db["grid_cells"].create_index("grid_id", unique=True)
    db["group_members"].create_index("user_id", unique=True)
    db["groups"].create_index("code", unique=True)


_init()


def get_db():
    """Return the database handle, or raise if not configured."""
    if db is None:
        raise RuntimeError(
            "MongoDB not configured. Set MONGODB_URI in backend/.env"
        )
    return db
