"""
Smart Route API — Groq LLM route suggestions driven by the user's
real run history stored in the MongoDB `posts` collection.

POST /smart-route/suggest
  Body: { location?: str }   (history now fetched from DB automatically)
  Returns: { narrative, waypoints, estimated_distance, estimated_points,
             zones_covered, activity_type }

POST /smart-route/personalized-plan
  Body: { location?: str }
  Returns: { summary, weekly_goal, daily_plans, focus_areas,
             nutrition_tip, territory_strategy, motivational_quote }
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from groq import Groq
from pydantic import BaseModel

from auth import get_current_user
from database import get_db

load_dotenv(dotenv_path=Path(__file__).parent / ".env")

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
MAX_POSTS    = 8   # last N posts to include in context

router = APIRouter(prefix="/smart-route", tags=["smart-route"])


# ── Schemas ───────────────────────────────────────────────────────

class SmartRouteRequest(BaseModel):
    location: Optional[str] = None   # e.g. "Mumbai, India"


class Waypoint(BaseModel):
    name: str
    note: str


class SmartRouteResponse(BaseModel):
    narrative:          str
    waypoints:          List[Waypoint]
    estimated_distance: str
    estimated_points:   str
    zones_covered:      str
    activity_type:      str   # "Run" | "Jog" | "Walk"


class PlanRequest(BaseModel):
    location: Optional[str] = None


class DailyPlan(BaseModel):
    day:           str   # e.g. "Monday"
    activity:      str   # e.g. "Easy Run"
    distance:      str   # e.g. "5 km"
    duration:      str   # e.g. "35 min"
    intensity:     str   # "Low" | "Medium" | "High" | "Rest"
    target_zones:  str   # e.g. "2 zones"
    tip:           str   # short coaching tip


class PersonalizedPlanResponse(BaseModel):
    summary:             str
    weekly_goal:         str
    daily_plans:         List[DailyPlan]
    focus_areas:         List[str]
    nutrition_tip:       str
    territory_strategy:  str
    motivational_quote:  str


# ── System prompt ─────────────────────────────────────────────────

_SYSTEM = """
You are FitNet AI, an elite fitness coach and territory strategy AI for the FitNet app.
Users capture real-world territory by running/jogging/walking GPS loops.
Your job is to analyse a user's recent run history pulled from the community feed
and suggest today's optimal smart route.

Always respond with a valid JSON object — no markdown fences, no extra text — matching exactly:
{
  "narrative": "<2-3 sentences: personal, motivating, data-driven advice based on history>",
  "waypoints": [
    { "name": "<place name>", "note": "<short tactical note>" },
    ...
  ],
  "estimated_distance": "<e.g. 7.4 km>",
  "estimated_points": "<e.g. +480 pts>",
  "zones_covered": "<e.g. 5 zones>",
  "activity_type": "<Run|Jog|Walk>"
}

Rules:
- Give 4–6 waypoints that form a realistic loop
- Tailor activity_type to the user's typical pace (< 6 min/km = Run, 6–8 = Jog, > 8 = Walk)
- If no history is available, give a solid beginner 5 km route
- Keep narrative under 60 words, energetic and specific to the data
- Waypoints should feel like real neighbourhood names in or near the user's location
""".strip()


_PLAN_SYSTEM = """
You are FitNet AI, an elite personal fitness coach and territory strategy advisor.
You analyse a user's complete profile (level, XP, win rate, distance history, power-ups)
and their recent run/walk/jog posts to craft a hyper-personalised 7-day fitness plan.

Always respond with a valid JSON object — no markdown fences, no extra text — matching exactly:
{
  "summary": "<2-3 sentence personalised assessment based on profile stats>",
  "weekly_goal": "<specific measurable goal for the week, e.g. '35 km total, capture 8 new zones'>",
  "daily_plans": [
    {
      "day": "<Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday>",
      "activity": "<e.g. Tempo Run | Easy Jog | Rest | Cross-Training | Long Run | Interval Sprint>",
      "distance": "<e.g. 6 km | Rest>",
      "duration": "<e.g. 40 min | Rest>",
      "intensity": "<Low|Medium|High|Rest>",
      "target_zones": "<e.g. 3 zones | Recovery>",
      "tip": "<short 1-sentence tactical tip for this day>"
    }
  ],
  "focus_areas": ["<e.g. Endurance>", "<e.g. Zone Capture>", "<e.g. Recovery>"],
  "nutrition_tip": "<1-2 sentences on nutrition/hydration for this week's intensity>",
  "territory_strategy": "<2-3 sentences on how to capture/defend territory this week based on stats>",
  "motivational_quote": "<a short, punchy motivational quote tailored to the user's level and stats>"
}

Rules:
- Generate plans for all 7 days (Mon-Sun), starting from today
- Tailor intensity to the user's level and recent pace data
- Include at least 1 rest or active-recovery day
- If win_rate > 70%, focus on expansion; if < 50%, focus on defending existing territory
- Scale distances to the user's typical run distance (don't jump more than 20% above)
- Keep summary under 60 words, data-driven and personal
- Make the motivational_quote feel authentic and specific to the user's journey
""".strip()


# ── Fetch & format user's post history from MongoDB ───────────────

def _relative_date(iso: str) -> str:
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        diff = datetime.now(timezone.utc) - dt
        days = diff.days
        if days == 0:  return "Today"
        if days == 1:  return "Yesterday"
        if days < 7:   return f"{days} days ago"
        return f"{days // 7} week(s) ago"
    except Exception:
        return iso


def _fetch_user_history(user_id: str) -> list[dict]:
    """Return the user's last MAX_POSTS posts formatted for the LLM prompt."""
    try:
        db = get_db()
        posts = list(
            db["posts"]
            .find({"user_id": user_id})
            .sort("created_at", -1)
            .limit(MAX_POSTS)
        )
    except Exception:
        return []

    rows = []
    for p in posts:
        stats = p.get("stats") or {}
        rows.append({
            "title":       p.get("title", "Untitled Run"),
            "activity":    p.get("activity_type", "Run"),
            "date":        _relative_date(p.get("created_at", "")),
            "distance":    stats.get("distance", "—"),
            "pace":        stats.get("pace", "—"),
            "time":        stats.get("time", "—"),
            "area_km2":    stats.get("area", "—"),
            "is_pr":       p.get("is_pr", False),
        })
    return rows


def _build_user_message(user_history: list[dict], location: str) -> str:
    loc = location or "the user's city"

    if not user_history:
        return (
            f"No run history found yet. Location: {loc}.\n"
            f"Suggest a beginner-friendly 5 km loop to get started."
        )

    lines = []
    for r in user_history:
        pr_tag = " [PERSONAL BEST]" if r["is_pr"] else ""
        lines.append(
            f"- {r['title']}{pr_tag} ({r['date']}) | {r['activity']} | "
            f"distance: {r['distance']}, pace: {r['pace']}, time: {r['time']}, "
            f"area captured: {r['area_km2']}"
        )

    return (
        f"Location: {loc}\n\n"
        f"User's recent community posts (real run data from MongoDB):\n"
        + "\n".join(lines)
        + "\n\nBased on this real history, suggest today's optimal smart route."
    )


# ── Helper: fetch user profile from MongoDB ──────────────────────

def _fetch_user_profile(user_id: str) -> dict:
    """Return the user's profile stats for the LLM context."""
    try:
        db = get_db()
        prof = db["profiles"].find_one({"user_id": user_id})
        if not prof:
            return {}
        return {
            "name":           prof.get("name", "Athlete"),
            "level":          prof.get("level", 1),
            "xp":             prof.get("xp", 0),
            "xp_next_level":  prof.get("xp_next_level", 10000),
            "coins":          prof.get("coins", 0),
            "total_distance": prof.get("total_distance", 0),
            "zones_secured":  prof.get("zones_secured", 0),
            "win_rate":       prof.get("win_rate", 50),
            "global_rank":    prof.get("global_rank", "Unranked"),
            "power_ups":      prof.get("power_ups", []),
        }
    except Exception:
        return {}


def _build_plan_message(profile: dict, history: list[dict], location: str) -> str:
    loc = location or "the user's city"
    name = profile.get("name", "Athlete")

    profile_block = (
        f"PLAYER PROFILE for {name}:\n"
        f"  Level: {profile.get('level', 'N/A')} | "
        f"XP: {profile.get('xp', 'N/A')} / {profile.get('xp_next_level', 'N/A')}\n"
        f"  Coins: {profile.get('coins', 'N/A')} | "
        f"Global Rank: {profile.get('global_rank', 'N/A')}\n"
        f"  Total Distance Run: {profile.get('total_distance', 'N/A')} km\n"
        f"  Zones Secured: {profile.get('zones_secured', 'N/A')} | "
        f"Win Rate: {profile.get('win_rate', 'N/A')}%\n"
        f"  Power-Ups Available: {', '.join(profile.get('power_ups', [])) or 'None'}\n"
        f"  Location: {loc}"
    )

    if history:
        lines = []
        for r in history:
            pr_tag = " [PERSONAL BEST]" if r["is_pr"] else ""
            lines.append(
                f"  - {r['title']}{pr_tag} ({r['date']}) | {r['activity']} | "
                f"dist: {r['distance']}, pace: {r['pace']}, time: {r['time']}, "
                f"area: {r['area_km2']}"
            )
        history_block = "RECENT RUN HISTORY:\n" + "\n".join(lines)
    else:
        history_block = "RECENT RUN HISTORY: No runs recorded yet — this is a new athlete."

    return (
        profile_block + "\n\n"
        + history_block
        + "\n\nBased on this complete profile and history, create the personalised 7-day plan."
    )


# ── Route ─────────────────────────────────────────────────────────

@router.post("/suggest", response_model=SmartRouteResponse)
def suggest_route(body: SmartRouteRequest, user=Depends(get_current_user)):
    if not GROQ_API_KEY:
        raise HTTPException(500, "GROQ_API_KEY not configured in backend .env")

    # 1. Pull real history from MongoDB
    user_history = _fetch_user_history(user.id)

    # 2. Build prompt
    user_msg = _build_user_message(user_history, body.location or "Mumbai, India")

    # 3. Call Groq
    client = Groq(api_key=GROQ_API_KEY)
    try:
        chat = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": _SYSTEM},
                {"role": "user",   "content": user_msg},
            ],
            temperature=0.7,
            max_tokens=600,
            response_format={"type": "json_object"},
        )
        data = json.loads(chat.choices[0].message.content)
    except Exception as exc:
        raise HTTPException(500, f"Groq LLM error: {exc}") from exc

    # 4. Validate & return
    waypoints = [
        Waypoint(name=w.get("name", "Zone"), note=w.get("note", ""))
        for w in data.get("waypoints", [])
    ]

    return SmartRouteResponse(
        narrative          = data.get("narrative",          "Let's push your limits today."),
        waypoints          = waypoints,
        estimated_distance = data.get("estimated_distance", "—"),
        estimated_points   = data.get("estimated_points",   "—"),
        zones_covered      = data.get("zones_covered",      "—"),
        activity_type      = data.get("activity_type",      "Run"),
    )


@router.post("/personalized-plan", response_model=PersonalizedPlanResponse)
def get_personalized_plan(body: PlanRequest, user=Depends(get_current_user)):
    if not GROQ_API_KEY:
        raise HTTPException(500, "GROQ_API_KEY not configured in backend .env")

    # 1. Fetch profile + history
    profile = _fetch_user_profile(user.id)
    history = _fetch_user_history(user.id)

    # 2. Build prompt
    user_msg = _build_plan_message(profile, history, body.location or "Mumbai, India")

    # 3. Call Groq
    client = Groq(api_key=GROQ_API_KEY)
    try:
        chat = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": _PLAN_SYSTEM},
                {"role": "user",   "content": user_msg},
            ],
            temperature=0.65,
            max_tokens=1200,
            response_format={"type": "json_object"},
        )
        data = json.loads(chat.choices[0].message.content)
    except Exception as exc:
        raise HTTPException(500, f"Groq LLM error: {exc}") from exc

    # 4. Parse daily_plans
    raw_days = data.get("daily_plans", [])
    daily_plans = [
        DailyPlan(
            day          = d.get("day",          "Day"),
            activity     = d.get("activity",     "Run"),
            distance     = d.get("distance",     "—"),
            duration     = d.get("duration",     "—"),
            intensity    = d.get("intensity",    "Medium"),
            target_zones = d.get("target_zones", "—"),
            tip          = d.get("tip",          ""),
        )
        for d in raw_days
    ]

    return PersonalizedPlanResponse(
        summary            = data.get("summary",            "Your personalised plan is ready."),
        weekly_goal        = data.get("weekly_goal",        "Complete 5 runs this week."),
        daily_plans        = daily_plans,
        focus_areas        = data.get("focus_areas",        []),
        nutrition_tip      = data.get("nutrition_tip",      ""),
        territory_strategy = data.get("territory_strategy", ""),
        motivational_quote = data.get("motivational_quote", "Keep pushing!"),
    )
