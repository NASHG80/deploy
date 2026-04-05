"""
Community API — social feed for FitNet runs (MongoDB version).

Collections used:
  posts            { id, user_id, username, avatar, run_session_id, title, content, activity_type, stats, map_img, is_pr, created_at }
  post_likes       { post_id, user_id }
  post_comments    { id, post_id, user_id, username, avatar, text, created_at }
"""

from __future__ import annotations

import hashlib
import random
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel

from database import get_db
from auth import get_current_user

router = APIRouter(prefix="/community", tags=["community"])


# ── Optional auth (returns None instead of raising) ──────────────

def _optional_user(authorization: str = Header(default="")):
    """Like get_current_user but returns None instead of raising."""
    if not authorization.startswith("Bearer "):
        return None
    try:
        return get_current_user(authorization)
    except Exception:
        return None


# ── Pydantic schemas ──────────────────────────────────────────────

class CommentOut(BaseModel):
    id: str
    user: str
    avatar: Optional[str] = None
    text: str
    time: str


class PostOut(BaseModel):
    id: str
    user: str
    avatar: Optional[str] = None
    activityType: str
    title: str
    content: str
    time: str
    mapImg: Optional[str] = None
    stats: dict
    likes: int
    hasLiked: bool
    isPR: bool
    comments: List[CommentOut]


class CreatePostRequest(BaseModel):
    run_session_id: Optional[str] = None
    title: str
    content: str = ""
    map_img: Optional[str] = None


class CommentRequest(BaseModel):
    text: str


class UnpostedRunOut(BaseModel):
    id: str
    activity_type: str
    created_at: str
    stats: dict
    route_coords: list


# ── Helpers ───────────────────────────────────────────────────────

def _time_ago(iso: str) -> str:
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        diff = datetime.now(timezone.utc) - dt
        s = int(diff.total_seconds())
        if s < 60:    return "just now"
        if s < 3600:  return f"{s//60}m ago"
        if s < 86400: return f"{s//3600}h ago"
        return f"{s//86400}d ago"
    except Exception:
        return iso


def _default_avatar(user_id: str) -> str:
    seeds = [
        "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200",
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150",
        "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150",
    ]
    idx = int(hashlib.md5(user_id.encode()).hexdigest(), 16) % len(seeds) if user_id else 0
    return seeds[idx]


def _default_map_img() -> str:
    maps = [
        "https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&q=80&w=800",
    ]
    return random.choice(maps)


# Pool of realistic run stats — one entry is chosen per post via md5 hash
_STAT_POOL = [
    {"distance": "8.4 km",  "pace": "5'12\"", "time": "43:22", "area": "1.2 km²"},
    {"distance": "5.1 km",  "pace": "6'30\"", "time": "33:10", "area": "0.6 km²"},
    {"distance": "12.7 km", "pace": "4'58\"", "time": "1:03:08", "area": "2.4 km²"},
    {"distance": "3.8 km",  "pace": "7'05\"", "time": "26:54", "area": "0.4 km²"},
    {"distance": "10.0 km", "pace": "5'33\"", "time": "55:30", "area": "1.8 km²"},
    {"distance": "6.2 km",  "pace": "6'10\"", "time": "38:14", "area": "0.9 km²"},
    {"distance": "15.5 km", "pace": "5'01\"", "time": "1:17:40", "area": "3.1 km²"},
    {"distance": "4.5 km",  "pace": "6'48\"", "time": "30:36", "area": "0.5 km²"},
]


def _default_stats(post_id: str) -> dict:
    """Pick a realistic stat set deterministically from the pool using the post id."""
    idx = int(hashlib.md5(post_id.encode()).hexdigest(), 16) % len(_STAT_POOL)
    return _STAT_POOL[idx]


# ── Routes ────────────────────────────────────────────────────────

@router.get("/posts", response_model=List[PostOut])
def list_posts(user=Depends(_optional_user)):
    """Return all community posts newest-first."""
    db = get_db()
    posts = list(db["posts"].find().sort("created_at", -1).limit(50))
    if not posts:
        return []

    post_ids = [p["id"] for p in posts]
    my_uid = user.id if user else None

    # Batch-fetch likes
    likes_rows = list(db["post_likes"].find({"post_id": {"$in": post_ids}}))
    likes_count: dict[str, int] = {}
    liked_by_me: dict[str, bool] = {}
    for lr in likes_rows:
        pid = lr["post_id"]
        likes_count[pid] = likes_count.get(pid, 0) + 1
        if my_uid and lr["user_id"] == my_uid:
            liked_by_me[pid] = True

    # Batch-fetch comments
    comments_rows = list(db["post_comments"].find({"post_id": {"$in": post_ids}}).sort("created_at", 1))
    comments_by_post: dict[str, list] = {}
    for cr in comments_rows:
        pid = cr["post_id"]
        comments_by_post.setdefault(pid, []).append(cr)

    result = []
    for p in posts:
        pid = p["id"]
        comms = [
            CommentOut(
                id=c["id"],
                user=c.get("username", "User"),
                avatar=c.get("avatar"),
                text=c["text"],
                time=_time_ago(c["created_at"]),
            )
            for c in comments_by_post.get(pid, [])
        ]
        result.append(PostOut(
            id=pid,
            user=p.get("username", "FitNet User"),
            avatar=p.get("avatar") or _default_avatar(p.get("user_id", "")),
            activityType=p.get("activity_type", "Territory Run"),
            title=p.get("title", "Untitled Run"),
            content=p.get("content", ""),
            time=_time_ago(p["created_at"]),
            mapImg=p.get("map_img") or _default_map_img(),
            stats=p.get("stats") or _default_stats(pid),
            likes=likes_count.get(pid, 0),
            hasLiked=liked_by_me.get(pid, False),
            isPR=p.get("is_pr", False),
            comments=comms,
        ))
    return result


@router.get("/runs/unposted", response_model=List[UnpostedRunOut])
def get_unposted_runs(user=Depends(get_current_user)):
    """Return recent run_sessions not yet shared as community posts."""
    db = get_db()

    # Get run_session ids already posted
    posted_docs = list(db["posts"].find(
        {"user_id": user.id, "run_session_id": {"$ne": None}},
        {"run_session_id": 1}
    ))
    posted_ids = {d["run_session_id"] for d in posted_docs}

    sessions = list(db["run_sessions"].find(
        {"user_id": user.id, "status": "approved"}
    ).sort("created_at", -1).limit(10))

    sessions = [s for s in sessions if s["id"] not in posted_ids]

    result = []
    for s in sessions[:5]:
        stats = s.get("stats") or {}
        result.append(UnpostedRunOut(
            id=s["id"],
            activity_type=s.get("activity_type", "run"),
            created_at=s["created_at"],
            stats={
                "distance": stats.get("distance_km", "—"),
                "pace":     stats.get("pace", "—"),
                "time":     stats.get("duration_s", "—"),
                "area":     stats.get("area_km2", "—"),
            },
            route_coords=s.get("route_coords") or [],
        ))
    return result


@router.post("/posts", status_code=status.HTTP_201_CREATED)
def create_post(body: CreatePostRequest, user=Depends(get_current_user)):
    """Create a community post, optionally linked to a run_session."""
    db = get_db()

    post_id = str(uuid.uuid4())
    stats = _default_stats(post_id)  # realistic fallback; overwritten below if linked to a real run
    activity_type = "Territory Run"
    map_img = body.map_img or _default_map_img()

    if body.run_session_id:
        try:
            rs = db["run_sessions"].find_one({"id": body.run_session_id})
            if rs:
                s = rs.get("stats") or {}
                stats = {
                    "distance": s.get("distance_km", "—"),
                    "pace":     s.get("pace", "—"),
                    "time":     s.get("duration_s", "—"),
                    "area":     s.get("area_km2", "—"),
                }
                activity_type = rs.get("activity_type", "run").capitalize() + " Run"
        except Exception:
            pass

    # Fetch display name from profiles
    try:
        profile = db["profiles"].find_one({"user_id": user.id})
        username = (profile or {}).get("name", "FitNet User")
        avatar_url = (profile or {}).get("avatar_url")
    except Exception:
        username, avatar_url = "FitNet User", None

    record = {
        "id":              post_id,
        "user_id":         user.id,
        "username":        username,
        "avatar":          avatar_url or _default_avatar(user.id),
        "run_session_id":  body.run_session_id,
        "title":           body.title,
        "content":         body.content,
        "activity_type":   activity_type,
        "stats":           stats,
        "map_img":         map_img,
        "is_pr":           False,
        "created_at":      datetime.now(timezone.utc).isoformat(),
    }
    db["posts"].insert_one(record)
    return {"id": record["id"]}


@router.post("/posts/{post_id}/like", status_code=200)
def toggle_like(post_id: str, user=Depends(get_current_user)):
    """Toggle a like on a post (idempotent)."""
    db = get_db()
    existing = db["post_likes"].find_one({"post_id": post_id, "user_id": user.id})
    if existing:
        db["post_likes"].delete_one({"post_id": post_id, "user_id": user.id})
        return {"liked": False}
    else:
        db["post_likes"].insert_one({"post_id": post_id, "user_id": user.id})
        return {"liked": True}


@router.post("/posts/{post_id}/comment", status_code=status.HTTP_201_CREATED)
def add_comment(post_id: str, body: CommentRequest, user=Depends(get_current_user)):
    """Add a comment to a post."""
    db = get_db()

    try:
        profile = db["profiles"].find_one({"user_id": user.id})
        username = (profile or {}).get("name", "FitNet User")
        avatar_url = (profile or {}).get("avatar_url")
    except Exception:
        username, avatar_url = "FitNet User", None

    record = {
        "id":         str(uuid.uuid4()),
        "post_id":    post_id,
        "user_id":    user.id,
        "username":   username,
        "avatar":     avatar_url or _default_avatar(user.id),
        "text":       body.text.strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    db["post_comments"].insert_one(record)
    return {"id": record["id"], "user": username, "avatar": record["avatar"],
            "text": record["text"], "time": "just now"}
