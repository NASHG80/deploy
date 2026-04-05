"""
Grid Conquest API — competitive territory system (MongoDB version).

Routes:
  POST /grids/run          – submit a completed GPS run for processing
  GET  /grids              – all owned grid cells (with optional viewport bbox)
  GET  /grids/mine         – current user's owned cells
  POST /grids/seed         – DEV: seed fake owned grids near a lat/lng
  POST /grids/seed-other   – DEV: seed fake grids for 2 demo competitors
"""

from __future__ import annotations

import hashlib
import math
import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel

from database import get_db
from auth import get_current_user

router = APIRouter(prefix="/grids", tags=["grids"])

# ── Game Constants ───────────────────────────────────────────────
# 0.004504 degrees ≈ 500 m at the equator
GRID_DEG = 0.004504

# Anti-cheat thresholds
MAX_SPEED_MS    = 25 / 3.6   # 25 km/h in m/s  — anything faster is flagged
MIN_DISTANCE_M  = 1000       # minimum 1 km per run
MIN_ACCURACY_M  = 50         # ignore GPS points with accuracy worse than 50 m
MAX_JUMP_M      = 200        # max plausible distance between two consecutive points

# Vivid palette — deterministic per user
_VIVID_PALETTE = [
    "#a855f7", "#3b82f6", "#22c55e", "#f59e0b",
    "#ec4899", "#06b6d4", "#f97316", "#84cc16",
    "#e11d48", "#8b5cf6",
]


# ── Helpers ──────────────────────────────────────────────────────

def user_color(user_id: str) -> str:
    idx = int(hashlib.md5(user_id.encode()).hexdigest(), 16) % len(_VIVID_PALETTE)
    return _VIVID_PALETTE[idx]


def grid_id_from_point(lat: float, lng: float) -> str:
    """Convert a GPS point to a 500 m grid cell ID."""
    glat = math.floor(lat / GRID_DEG)
    glng = math.floor(lng / GRID_DEG)
    return f"{glat}:{glng}"


def grid_bounds(grid_id: str) -> List[float]:
    """Return the [sw_lng, sw_lat, ne_lng, ne_lat] bounds of a grid cell."""
    glat, glng = map(int, grid_id.split(":"))
    sw_lat = glat * GRID_DEG
    sw_lng = glng * GRID_DEG
    ne_lat = sw_lat + GRID_DEG
    ne_lng = sw_lng + GRID_DEG
    return [sw_lng, sw_lat, ne_lng, ne_lat]


def haversine_m(p1: List[float], p2: List[float]) -> float:
    """Haversine distance in metres between [lng, lat] points."""
    R = 6_371_000
    lat1, lng1 = math.radians(p1[1]), math.radians(p1[0])
    lat2, lng2 = math.radians(p2[1]), math.radians(p2[0])
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


# ── Schemas ──────────────────────────────────────────────────────

class GpsPoint(BaseModel):
    lng: float
    lat: float
    ts: float           # Unix timestamp in seconds (float)
    accuracy: float = 9999.0   # metres; default high (bad) if not supplied


class RunSubmitRequest(BaseModel):
    activity_type: str          # "walk" | "jog" | "run"
    points: List[GpsPoint]      # ordered GPS trail with timestamps


class GridCellOut(BaseModel):
    grid_id: str
    owner_id: str
    owner_color: str
    top_score: float            # m/s — speed the next user must beat
    activity_type: str
    last_captured_at: str
    bounds: List[float]         # [sw_lng, sw_lat, ne_lng, ne_lat]


class RunResultOut(BaseModel):
    status: str                 # "approved" | "flagged"
    reason: str | None
    grids_claimed: int
    grids_contested: int        # seen but didn't beat existing owner
    flags: List[str]            # list of anti-cheat violation strings


class SeedRequest(BaseModel):
    lat: float
    lng: float
    activity_type: str = "run"
    count: int = 3


# ── Anti-cheat engine ────────────────────────────────────────────

def validate_run(points: List[GpsPoint], activity_type: str) -> RunResultOut:
    flags: List[str] = []

    if len(points) < 3:
        return RunResultOut(status="flagged", reason="Too few GPS points.",
                            grids_claimed=0, grids_contested=0, flags=["too_few_points"])

    good = [p for p in points if p.accuracy <= MIN_ACCURACY_M]
    if len(good) < 3:
        good = points

    total_dist = 0.0
    max_seg_speed = 0.0
    total_time = good[-1].ts - good[0].ts

    for i in range(1, len(good)):
        p1 = [good[i-1].lng, good[i-1].lat]
        p2 = [good[i].lng,   good[i].lat]
        dt = good[i].ts - good[i-1].ts
        d  = haversine_m(p1, p2)

        if d > MAX_JUMP_M:
            flags.append(f"teleport_at_idx_{i}_dist_{d:.0f}m")

        if dt > 0:
            seg_speed = d / dt
            max_seg_speed = max(max_seg_speed, seg_speed)
            if seg_speed > MAX_SPEED_MS:
                flags.append(f"speed_violation_{seg_speed*3.6:.1f}kmh_at_idx_{i}")

        total_dist += d

    if total_dist < MIN_DISTANCE_M:
        flags.append(f"too_short_{total_dist:.0f}m_min_{MIN_DISTANCE_M}m")

    start_pt = [good[0].lng,  good[0].lat]
    end_pt   = [good[-1].lng, good[-1].lat]
    loop_gap = haversine_m(start_pt, end_pt)
    if loop_gap > 200:
        flags.append(f"not_a_loop_gap_{loop_gap:.0f}m")

    if total_time > 0:
        avg_speed = total_dist / total_time
        if avg_speed > MAX_SPEED_MS:
            flags.append(f"avg_speed_too_fast_{avg_speed*3.6:.1f}kmh")

    run_status = "flagged" if flags else "approved"
    return RunResultOut(
        status=run_status,
        reason="; ".join(flags) if flags else None,
        grids_claimed=0, grids_contested=0, flags=flags,
    )


# ── Grid acquisition logic ───────────────────────────────────────

def process_grids(points: List[GpsPoint], user_id: str, activity_type: str) -> tuple[int, int]:
    db = get_db()
    grid_entries: dict[str, list] = {}
    for pt in points:
        gid = grid_id_from_point(pt.lat, pt.lng)
        grid_entries.setdefault(gid, []).append(pt)

    grid_scores: dict[str, float] = {}
    for gid, pts in grid_entries.items():
        if len(pts) < 2:
            grid_scores[gid] = 0.1
            continue
        dist = sum(haversine_m([pts[j-1].lng, pts[j-1].lat], [pts[j].lng, pts[j].lat])
                   for j in range(1, len(pts)))
        time_span = pts[-1].ts - pts[0].ts
        grid_scores[gid] = dist / time_span if time_span > 0 else 0.1

    now = datetime.now(timezone.utc).isoformat()
    color = user_color(user_id)
    claimed = 0
    contested = 0

    gids = list(grid_scores.keys())
    existing_docs = list(db["grid_cells"].find({"grid_id": {"$in": gids}}, {"grid_id": 1, "top_score": 1}))
    existing: dict[str, float] = {d["grid_id"]: d["top_score"] for d in existing_docs}

    from pymongo import UpdateOne
    ops = []
    for gid, score in grid_scores.items():
        current_top = existing.get(gid)
        if current_top is None or score > current_top:
            ops.append(UpdateOne(
                {"grid_id": gid},
                {"$set": {
                    "grid_id": gid,
                    "owner_id": user_id,
                    "owner_color": color,
                    "top_score": round(score, 4),
                    "activity_type": activity_type,
                    "last_captured_at": now,
                }},
                upsert=True,
            ))
            claimed += 1
        else:
            contested += 1

    if ops:
        db["grid_cells"].bulk_write(ops)

    return claimed, contested


def _to_out(row: dict) -> GridCellOut:
    return GridCellOut(
        grid_id=row["grid_id"],
        owner_id=row["owner_id"],
        owner_color=row["owner_color"],
        top_score=row.get("top_score", 0),
        activity_type=row.get("activity_type", "run"),
        last_captured_at=row.get("last_captured_at", ""),
        bounds=grid_bounds(row["grid_id"]),
    )


# ── Routes ───────────────────────────────────────────────────────

@router.post("/run", response_model=RunResultOut)
def submit_run(body: RunSubmitRequest, user=Depends(get_current_user)):
    db = get_db()
    result = validate_run(body.points, body.activity_type)

    # Log the session
    try:
        # Simplify the route to at most 80 points to keep DB row small
        pts = body.points
        step = max(1, len(pts) // 80)
        sampled = pts[::step]
        route_coords = [[round(p.lng, 6), round(p.lat, 6)] for p in sampled]

        db["run_sessions"].insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user.id,
            "activity_type": body.activity_type,
            "status": result.status,
            "flags": result.flags,
            "total_points": len(body.points),
            "route_coords": route_coords,   # simplified [[lng,lat], ...]
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    except Exception:
        pass  # Non-fatal

    if result.status == "flagged":
        return result

    claimed, contested = process_grids(body.points, user.id, body.activity_type)
    result.grids_claimed = claimed
    result.grids_contested = contested
    return result


@router.get("", response_model=List[GridCellOut])
def list_all_grids(
    min_lat: float | None = None,
    max_lat: float | None = None,
    min_lng: float | None = None,
    max_lng: float | None = None,
):
    db = get_db()
    cells = list(db["grid_cells"].find().sort("last_captured_at", -1))
    return [_to_out(c) for c in cells]


@router.get("/mine", response_model=List[GridCellOut])
def list_my_grids(user=Depends(get_current_user)):
    db = get_db()
    cells = list(db["grid_cells"].find({"owner_id": user.id}).sort("last_captured_at", -1))
    return [_to_out(c) for c in cells]


# ── DEV seed helpers ─────────────────────────────────────────────

@router.post("/seed", response_model=List[GridCellOut], status_code=status.HTTP_201_CREATED)
def seed_my_grids(body: SeedRequest, authorization: str = Header(default="")):
    db = get_db()

    resolved_user_id = "demo-user-me-0000-000000000000"
    if authorization.startswith("Bearer "):
        from auth import get_current_user as _auth
        try:
            user = _auth(authorization)
            resolved_user_id = user.id
        except Exception:
            pass

    inserted = []
    for i in range(max(1, min(body.count, 6))):
        lat_off = (i // 3) * GRID_DEG
        lng_off = (i %  3) * GRID_DEG
        gid   = grid_id_from_point(body.lat + lat_off, body.lng + lng_off)
        color = user_color(resolved_user_id)
        now   = datetime.now(timezone.utc).isoformat()
        record = {
            "grid_id":          gid,
            "owner_id":         resolved_user_id,
            "owner_color":      color,
            "top_score":        round(2.5 + i * 0.3, 4),
            "activity_type":    body.activity_type,
            "last_captured_at": now,
        }
        db["grid_cells"].update_one({"grid_id": gid}, {"$set": record}, upsert=True)
        inserted.append(_to_out(record))

    return inserted


@router.post("/seed-other", response_model=List[GridCellOut], status_code=status.HTTP_201_CREATED)
def seed_other_grids(body: SeedRequest):
    db = get_db()

    fake_users = [
        "00000000-demo-aaaa-0000-000000000001",
        "00000000-demo-bbbb-0000-000000000002",
    ]
    inserted = []
    for fi, fake_uid in enumerate(fake_users):
        for i in range(max(1, min(body.count, 3))):
            lat_off = fi * GRID_DEG * 1.1
            lng_off = i  * GRID_DEG * 1.1
            gid   = grid_id_from_point(body.lat + lat_off, body.lng + lng_off)
            color = user_color(fake_uid)
            now   = datetime.now(timezone.utc).isoformat()
            record = {
                "grid_id":          gid,
                "owner_id":         fake_uid,
                "owner_color":      color,
                "top_score":        round(1.8 + fi * 0.5 + i * 0.2, 4),
                "activity_type":    body.activity_type,
                "last_captured_at": now,
            }
            db["grid_cells"].update_one({"grid_id": gid}, {"$set": record}, upsert=True)
            inserted.append(_to_out(record))

    return inserted
