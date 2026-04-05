"""
Challenges API — 20 hardcoded daily challenges + royalty points (MongoDB version).

Collections used:
  user_challenges  { user_id, challenge_id, status, progress, updated_at }
  profiles         { user_id, ..., royalty_points }
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from database import get_db
from auth import get_current_user

router = APIRouter(prefix="/challenges", tags=["challenges"])


# ── 20 Hardcoded challenges (no DB table) ────────────────────────
CHALLENGES = [
    {"id": "c01", "title": "First Blood",         "desc": "Secure your very first zone.",                   "target": 1,  "points": 100,  "category": "Territory"},
    {"id": "c02", "title": "Sector Dominator",    "desc": "Capture 3 distinct zones in a single day.",      "target": 3,  "points": 500,  "category": "Territory"},
    {"id": "c03", "title": "Iron Lungs",           "desc": "Maintain a 5-day running streak (≥ 2 km).",      "target": 5,  "points": 1000, "category": "Streak"},
    {"id": "c04", "title": "Night Stalker",        "desc": "Complete a run between 12 AM and 4 AM.",          "target": 1,  "points": 250,  "category": "Time"},
    {"id": "c05", "title": "Speed Demon",          "desc": "Average pace under 5 min/km for a full run.",    "target": 1,  "points": 400,  "category": "Speed"},
    {"id": "c06", "title": "City Mapper",          "desc": "Own zones in 3 different neighbourhoods.",        "target": 3,  "points": 600,  "category": "Exploration"},
    {"id": "c07", "title": "Marathon King",        "desc": "Run a total of 42 km in one week.",               "target": 42, "points": 2000, "category": "Distance"},
    {"id": "c08", "title": "Weekend Warrior",      "desc": "Run on both Saturday and Sunday.",                "target": 2,  "points": 300,  "category": "Streak"},
    {"id": "c09", "title": "Shadow Clone",         "desc": "Post 3 activities to the community feed.",        "target": 3,  "points": 150,  "category": "Social"},
    {"id": "c10", "title": "Zone Flipper",         "desc": "Recapture a zone previously stolen from you.",    "target": 1,  "points": 350,  "category": "Territory"},
    {"id": "c11", "title": "Dawn Patrol",          "desc": "Run before 6 AM.",                                "target": 1,  "points": 200,  "category": "Time"},
    {"id": "c12", "title": "Endurance Beast",      "desc": "Complete a run longer than 90 minutes.",          "target": 1,  "points": 800,  "category": "Distance"},
    {"id": "c13", "title": "Social Butterfly",     "desc": "Receive 10 likes on your posts.",                 "target": 10, "points": 200,  "category": "Social"},
    {"id": "c14", "title": "Heat Seeker",          "desc": "Run in the same zone 3 days in a row.",           "target": 3,  "points": 450,  "category": "Territory"},
    {"id": "c15", "title": "Cold Blood",           "desc": "Run when outdoor temp is below 15°C.",            "target": 1,  "points": 300,  "category": "Weather"},
    {"id": "c16", "title": "Phantom Runner",       "desc": "Complete a run without pausing once.",            "target": 1,  "points": 500,  "category": "Speed"},
    {"id": "c17", "title": "Empire Builder",       "desc": "Own 10 or more zones simultaneously.",            "target": 10, "points": 1500, "category": "Territory"},
    {"id": "c18", "title": "Pack Leader",          "desc": "Finish in the top 3 of your sector leaderboard.", "target": 1,  "points": 700,  "category": "Rank"},
    {"id": "c19", "title": "Commuter Crusader",    "desc": "Run 5 km between 7 AM and 9 AM.",                 "target": 1,  "points": 250,  "category": "Time"},
    {"id": "c20", "title": "Legendary Status",     "desc": "Earn 5,000 royalty points total.",                "target": 5000, "points": 2500, "category": "Milestone"},
]

CHALLENGE_MAP = {c["id"]: c for c in CHALLENGES}


# ── Schemas ───────────────────────────────────────────────────────

class ChallengeOut(BaseModel):
    id: str
    title: str
    desc: str
    target: int
    points: int
    category: str
    status: str        # "available" | "active" | "completed" | "claimed"
    progress: int


class PointsOut(BaseModel):
    royalty_points: int


# ── Routes ────────────────────────────────────────────────────────

@router.get("", response_model=List[ChallengeOut])
def list_challenges(user=Depends(get_current_user)):
    """Return 20 hardcoded challenges merged with the user's progress rows."""
    db = get_db()
    rows = list(db["user_challenges"].find({"user_id": user.id}))
    user_rows = {r["challenge_id"]: r for r in rows}

    result = []
    for c in CHALLENGES:
        row = user_rows.get(c["id"])
        result.append(ChallengeOut(
            id=c["id"],
            title=c["title"],
            desc=c["desc"],
            target=c["target"],
            points=c["points"],
            category=c["category"],
            status=row["status"] if row else "available",
            progress=row.get("progress", 0) if row else 0,
        ))
    return result


# ── IMPORTANT: /points must be declared BEFORE /{challenge_id} routes
# so FastAPI doesn't capture the literal string 'points' as a path param.
@router.get("/points", response_model=PointsOut)
def get_royalty_points(user=Depends(get_current_user)):
    """Return the current user's royalty points."""
    db = get_db()
    prof = db["profiles"].find_one({"user_id": user.id})
    pts = (prof or {}).get("royalty_points", 0) or 0
    return PointsOut(royalty_points=pts)


@router.post("/{challenge_id}/start", status_code=200)
def start_challenge(challenge_id: str, user=Depends(get_current_user)):
    """Mark a challenge as active for this user."""
    if challenge_id not in CHALLENGE_MAP:
        raise HTTPException(404, "Challenge not found.")
    db = get_db()

    # Only set to active if not already started (don't reset progress)
    existing = db["user_challenges"].find_one({"user_id": user.id, "challenge_id": challenge_id})
    if not existing:
        db["user_challenges"].insert_one({
            "user_id":      user.id,
            "challenge_id": challenge_id,
            "status":       "active",
            "progress":     0,
            "updated_at":   datetime.now(timezone.utc).isoformat(),
        })
    return {"status": "active"}


@router.post("/{challenge_id}/claim", status_code=200)
def claim_challenge(challenge_id: str, user=Depends(get_current_user)):
    """
    Claim reward for a completed challenge.
    Marks the row as 'claimed' and adds points to profiles.royalty_points.
    """
    if challenge_id not in CHALLENGE_MAP:
        raise HTTPException(404, "Challenge not found.")
    db = get_db()

    pts = CHALLENGE_MAP[challenge_id]["points"]

    # Update challenge status to claimed
    db["user_challenges"].update_one(
        {"user_id": user.id, "challenge_id": challenge_id},
        {"$set": {"status": "claimed", "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )

    # Increment royalty points
    db["profiles"].update_one(
        {"user_id": user.id},
        {"$inc": {"royalty_points": pts}},
    )

    return {"points_awarded": pts}
@router.post("/announce", status_code=200)
async def announce_marathon(title: str, msg: str, user=Depends(get_current_user)):
    """Broadcast a new marathon or challenge event to all active users."""
    # In a real app, check if user.is_admin
    from notification_service import broadcast_notification
    await broadcast_notification(title, msg, "challenge")
    return {"status": "broadcast_sent"}
