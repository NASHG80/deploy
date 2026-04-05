"""
Groups API — team creation, joining, leaving, and membership queries (MongoDB version).

Routes:
  POST   /groups              – create a new group (authenticated)
  POST   /groups/join         – join a group by code (authenticated, one-at-a-time enforced)
  DELETE /groups/leave        – leave current group (authenticated)
  GET    /groups/me           – get caller's current group + all members

MongoDB collections required:
  groups         { id, name, code, owner_id, created_at }
  group_members  { id, group_id, user_id, joined_at }
"""

from __future__ import annotations

import hashlib
import random
import string
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from database import get_db
from auth import get_current_user

router = APIRouter(prefix="/groups", tags=["groups"])


# ── Code generator ─────────────────────────────────────────────────────

def _generate_code(name: str) -> str:
    """Generate a unique join code like TEAM-X9KA."""
    prefix = (name or "GRP").upper().replace(" ", "")[:4].ljust(4, "X")
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"{prefix}-{suffix}"


def _user_color(user_id: str) -> str:
    palette = ["#EB0003", "#3b82f6", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#06b6d4", "#f97316"]
    idx = int(hashlib.md5(user_id.encode()).hexdigest(), 16) % len(palette)
    return palette[idx]


# ── Schemas ────────────────────────────────────────────────────────────

class CreateGroupRequest(BaseModel):
    name: str
    member_usernames: List[str] = []


class JoinGroupRequest(BaseModel):
    code: str


class MemberOut(BaseModel):
    user_id: str
    username: str
    color: str
    joined_at: str


class GroupOut(BaseModel):
    id: str
    name: str
    code: str
    owner_id: str
    created_at: str
    members: List[MemberOut] = []


# ── Helper: find squad membership for user ──────────────────────────────

def _get_user_group(user_id: str) -> Optional[dict]:
    """Returns the group_members doc for the user, or None."""
    db = get_db()
    return db["group_members"].find_one({"user_id": user_id})


def _get_group_with_members(group_id: str) -> GroupOut:
    """Fetch group + members (resolved names from profiles)."""
    db = get_db()

    group = db["groups"].find_one({"id": group_id})
    if not group:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group not found.")

    members_raw = list(db["group_members"].find({"group_id": group_id}))

    members = []
    for m in members_raw:
        uid = m["user_id"]
        # Resolve display name from profiles collection
        prof = db["profiles"].find_one({"user_id": uid})
        username = (prof or {}).get("name") or uid[:8]
        members.append(MemberOut(
            user_id=uid,
            username=username,
            color=_user_color(uid),
            joined_at=m.get("joined_at", ""),
        ))

    return GroupOut(
        id=group["id"],
        name=group["name"],
        code=group["code"],
        owner_id=group["owner_id"],
        created_at=group["created_at"],
        members=members,
    )


# ── Routes ──────────────────────────────────────────────────────────────

@router.post("", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
def create_group(body: CreateGroupRequest, user=Depends(get_current_user)):
    """Create a new group. Caller auto-joins as owner. One group per user enforced."""
    db = get_db()

    existing = _get_user_group(user.id)
    if existing:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "You are already a member of a group. Leave it before creating a new one.",
        )

    # Generate a unique code (retry on collision)
    code = ""
    for _ in range(5):
        code = _generate_code(body.name)
        if not db["groups"].find_one({"code": code}):
            break

    now = datetime.now(timezone.utc).isoformat()
    group_id = str(uuid.uuid4())

    db["groups"].insert_one({
        "id": group_id,
        "name": body.name,
        "code": code,
        "owner_id": user.id,
        "created_at": now,
    })

    db["group_members"].insert_one({
        "id": str(uuid.uuid4()),
        "group_id": group_id,
        "user_id": user.id,
        "role": "owner",
        "joined_at": now,
    })

    # Resolve and add extra members by username
    for username in body.member_usernames:
        username = username.strip()
        if not username:
            continue
        try:
            prof = db["profiles"].find_one({"name": username})
            if not prof:
                continue
            invited_uid = prof["user_id"]
            if invited_uid == user.id:
                continue
            already = _get_user_group(invited_uid)
            if already:
                continue
            db["group_members"].insert_one({
                "id": str(uuid.uuid4()),
                "group_id": group_id,
                "user_id": invited_uid,
                "joined_at": now,
            })
        except Exception:
            pass

    return _get_group_with_members(group_id)


@router.post("/join", response_model=GroupOut)
def join_group(body: JoinGroupRequest, user=Depends(get_current_user)):
    db = get_db()

    target_group = db["groups"].find_one({"code": body.code.strip().upper()})
    if not target_group:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group code not found. Check with your group admin.")

    existing_membership = _get_user_group(user.id)
    if existing_membership:
        if existing_membership["group_id"] == target_group["id"]:
            raise HTTPException(status.HTTP_409_CONFLICT, "ALREADY_IN_THIS_GROUP")
        raise HTTPException(status.HTTP_409_CONFLICT, "ALREADY_IN_A_GROUP")

    now = datetime.now(timezone.utc).isoformat()
    db["group_members"].insert_one({
        "id": str(uuid.uuid4()),
        "group_id": target_group["id"],
        "user_id": user.id,
        "joined_at": now,
    })

    return _get_group_with_members(target_group["id"])


@router.delete("/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_group(user=Depends(get_current_user)):
    db = get_db()
    membership = _get_user_group(user.id)
    if not membership:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "You are not in any group.")
    db["group_members"].delete_one({"user_id": user.id})


@router.get("/me", response_model=Optional[GroupOut])
def get_my_group(user=Depends(get_current_user)):
    membership = _get_user_group(user.id)
    if not membership:
        return None
    return _get_group_with_members(membership["group_id"])


@router.get("/search-user")
def search_user(username: str = Query(..., min_length=1)):
    db = get_db()
    prof = db["profiles"].find_one({"name": username})
    if not prof:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No user found with username '{username}'.")
    return {"user_id": prof["user_id"], "username": prof["name"]}
