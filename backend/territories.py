"""
Territories API – Phase 2 of the Live Run plan (MongoDB version).
Routes:
  POST /territories        – save a captured territory
  GET  /territories        – fetch all territories (for /map)
  GET  /territories/mine   – fetch only the authed user's territories
  POST /territories/seed   – DEV: seed fake territories
  POST /territories/seed-other – DEV: seed fake territories for demo users
"""

from __future__ import annotations

import hashlib
import random
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from shapely.geometry import Polygon as ShapelyPolygon

from database import get_db
from auth import get_current_user

router = APIRouter(prefix="/territories", tags=["territories"])


# ── Schemas ──────────────────────────────────────────────────────

class CaptureRequest(BaseModel):
    activity_type: str          # "walk" | "jog" | "run"
    polygon: List[List[float]]  # [[lng, lat], ...] – closed ring, first == last


class TerritoryOut(BaseModel):
    id: str
    user_id: str
    activity_type: str
    polygon: List[List[float]]
    area_km2: float
    color: str
    completed_at: str


class SeedRequest(BaseModel):
    lat: float
    lng: float
    activity_type: str = "run"
    count: int = 1
    user_id: str | None = None


# ── Helpers ──────────────────────────────────────────────────────

def compute_area_km2(ring: List[List[float]]) -> float:
    """Approximate area using Shapely (1° ≈ 111.32 km)."""
    try:
        coords = [(p[0], p[1]) for p in ring]
        area_deg2 = ShapelyPolygon(coords).area
        return round(area_deg2 * (111.32 ** 2), 6)
    except Exception:
        return 0.0


def user_color(user_id: str) -> str:
    VIVID_PALETTE = [
        "#a855f7", "#3b82f6", "#22c55e", "#f59e0b",
        "#ec4899", "#06b6d4", "#f97316", "#84cc16",
        "#e11d48", "#8b5cf6",
    ]
    idx = int(hashlib.md5(user_id.encode()).hexdigest(), 16) % len(VIVID_PALETTE)
    return VIVID_PALETTE[idx]


def _to_out(doc: dict) -> TerritoryOut:
    return TerritoryOut(
        id=doc["id"],
        user_id=doc["user_id"],
        activity_type=doc["activity_type"],
        polygon=doc["polygon"],
        area_km2=doc["area_km2"],
        color=doc["color"],
        completed_at=doc["completed_at"],
    )


# ── Routes ───────────────────────────────────────────────────────

@router.post("", response_model=TerritoryOut, status_code=status.HTTP_201_CREATED)
async def capture_territory(body: CaptureRequest, user=Depends(get_current_user)):
    db = get_db()

    if len(body.polygon) < 4:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Polygon must have at least 4 points (3 unique + closing point).",
        )

    territory_id = str(uuid.uuid4())
    area = compute_area_km2(body.polygon)
    color = user_color(user.id)
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()

    record = {
        "id": territory_id,
        "user_id": user.id,
        "activity_type": body.activity_type,
        "polygon": body.polygon,
        "area_km2": area,
        "color": color,
        "completed_at": now_iso,
    }

    # ── Update Run Behavior Stats ──
    # If this is the user's first capture of the current day, we store the start time.
    start_of_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    has_run_today = db["territories"].count_documents({"user_id": user.id, "completed_at": {"$gte": start_of_today.isoformat()}})
    
    if has_run_today == 0:
        # First run! Record the time: e.g. "07:45"
        start_time_str = now.strftime("%H:%M")
        db["profiles"].update_one(
            {"user_id": user.id}, 
            {"$set": {"last_run_start_time": start_time_str}},
            upsert=True
        )

    # ── Real-Time Territory Alert (Simplified) ──
    # Check if this new polygon intersects with any OTHER user's recently captured territories.
    # Note: For speed, real apps use spatial indexes (2dsphere).
    others = list(db["territories"].find({"user_id": {"$ne": user.id}}).sort("completed_at", -1).limit(5))
    new_poly = ShapelyPolygon(body.polygon)
    
    from notification_service import notify_user
    for t in others:
        try:
            old_poly = ShapelyPolygon(t["polygon"])
            if new_poly.intersects(old_poly):
                # Notify the person who OWNED the older territory.
                await notify_user(
                    t["user_id"],
                    "Territory Alert! 🏃‍♂️",
                    f"Someone is running in your territory near {t['id'][:4]}. Stay competitive!",
                    "territory"
                )
                break # Only notify once for simplicity
        except:
            continue

    db["territories"].insert_one(record)
    return _to_out(record)


@router.get("", response_model=List[TerritoryOut])
def list_all_territories():
    db = get_db()
    docs = list(db["territories"].find().sort("completed_at", -1))
    return [_to_out(d) for d in docs]


@router.get("/mine", response_model=List[TerritoryOut])
def list_my_territories(user=Depends(get_current_user)):
    db = get_db()
    docs = list(db["territories"].find({"user_id": user.id}).sort("completed_at", -1))
    return [_to_out(d) for d in docs]


# ── Dev/Demo helpers ─────────────────────────────────────────────

def _make_polygon_near(lat: float, lng: float, size_deg: float = 0.001) -> List[List[float]]:
    offset = lambda: random.uniform(-size_deg * 2, size_deg * 2)
    pts = [
        [lng + size_deg + offset(),        lat + size_deg + offset()],
        [lng + size_deg * 1.5 + offset(),  lat + offset()           ],
        [lng + size_deg + offset(),        lat - size_deg + offset()],
        [lng - size_deg + offset(),        lat - size_deg + offset()],
        [lng - size_deg * 1.5 + offset(),  lat + offset()           ],
        [lng - size_deg + offset(),        lat + size_deg + offset()],
    ]
    pts.append(pts[0])
    return pts


@router.post("/seed", response_model=List[TerritoryOut], status_code=status.HTTP_201_CREATED)
def seed_my_territory(body: SeedRequest, authorization: str = Header(default="")):
    db = get_db()

    resolved_user_id = body.user_id or "demo-user-me-0000-000000000000"
    if authorization.startswith("Bearer "):
        try:
            user = get_current_user(authorization)
            resolved_user_id = user.id
        except Exception:
            pass

    inserted = []
    for i in range(max(1, min(body.count, 5))):
        size = random.uniform(0.0005, 0.002)
        polygon = _make_polygon_near(body.lat, body.lng + i * 0.004, size_deg=size)
        area = compute_area_km2(polygon)
        color = user_color(resolved_user_id)
        now = datetime.now(timezone.utc).isoformat()
        record = {
            "id": str(uuid.uuid4()),
            "user_id": resolved_user_id,
            "activity_type": body.activity_type,
            "polygon": polygon,
            "area_km2": area,
            "color": color,
            "completed_at": now,
        }
        db["territories"].insert_one(record)
        inserted.append(_to_out(record))

    return inserted


@router.post("/seed-other", response_model=List[TerritoryOut], status_code=status.HTTP_201_CREATED)
def seed_other_users(body: SeedRequest):
    db = get_db()
    inserted = []
    fake_user_ids = [
        "00000000-demo-aaaa-0000-000000000001",
        "00000000-demo-bbbb-0000-000000000002",
    ]

    for fi, fake_uid in enumerate(fake_user_ids):
        for i in range(max(1, min(body.count, 3))):
            size = random.uniform(0.0005, 0.002)
            polygon = _make_polygon_near(
                body.lat + fi * 0.005,
                body.lng + i * 0.005 - fi * 0.003,
                size_deg=size,
            )
            area = compute_area_km2(polygon)
            color = user_color(fake_uid)
            now = datetime.now(timezone.utc).isoformat()
            record = {
                "id": str(uuid.uuid4()),
                "user_id": fake_uid,
                "activity_type": body.activity_type,
                "polygon": polygon,
                "area_km2": area,
                "color": color,
                "completed_at": now,
            }
            db["territories"].insert_one(record)
            inserted.append(_to_out(record))

    return inserted
