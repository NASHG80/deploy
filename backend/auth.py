"""
Authentication API — custom JWT + MongoDB.

Routes:
    POST /auth/signup    – create account, return JWT
    POST /auth/login     – verify credentials, return JWT
    GET  /auth/me        – return current user profile
    PATCH /auth/profile  – update display name
"""

import os
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Optional,List
import bcrypt
import jwt
from fastapi import APIRouter, Header, HTTPException, status, Depends
from pydantic import BaseModel, EmailStr
from dotenv import load_dotenv

from database import get_db

load_dotenv(dotenv_path=Path(__file__).parent / ".env")

JWT_SECRET = os.getenv("JWT_SECRET_KEY", "change-me-in-production")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_HOURS = 72  # tokens last 3 days


def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def _verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())

router = APIRouter(prefix="/auth", tags=["auth"])


# ── Schemas ──────────────────────────────────────────────────────

class AuthRequest(BaseModel):
    email: EmailStr
    password: str
    name: str = ""


class AuthResponse(BaseModel):
    user_id: str
    email: str
    name: str = ""
    access_token: str


class MeResponse(BaseModel):
    user_id: str
    email: str
    name: str = ""
    phone_number: str = ""
    level: int = 12
    coins: int = 1200
    xp: int = 8400
    xp_next_level: int = 10000
    total_distance: float = 342.0
    zones_secured: int = 48
    win_rate: float = 78.0
    global_rank: str = "#4k"
    phone_number: str = ""
    squad_name: Optional[str] = None
    heatmap: List[int] = []
    power_ups: List[str] = []

class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    phone_number: Optional[str] = None


# ── JWT helpers ──────────────────────────────────────────────────

def _create_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


# ── Shared auth dependency ───────────────────────────────────────
# Returns a simple namespace with .id and .email so route handlers
# can keep the same `user.id` / `user.email` pattern they had before.

class _UserCtx:
    def __init__(self, user_id: str, email: str):
        self.id = user_id
        self.email = email


def get_current_user(authorization: str = Header(...)):
    """Validate Bearer token and return a lightweight user context."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing or malformed Authorization header.")
    token = authorization.replace("Bearer ", "").strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token has expired.")
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token.")

    user_id = payload.get("sub")
    email = payload.get("email", "")
    if not user_id:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token payload.")
    return _UserCtx(user_id, email)


# ── Routes ───────────────────────────────────────────────────────

@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(body: AuthRequest):
    db = get_db()

    # Check uniqueness
    if db["users"].find_one({"email": body.email}):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Email already registered.")

    user_id = str(uuid.uuid4())
    hashed = _hash_password(body.password)
    now = datetime.now(timezone.utc).isoformat()

    db["users"].insert_one({
        "user_id": user_id,
        "email": body.email,
        "password_hash": hashed,
        "created_at": now,
    })

    display_name = body.name.strip() if body.name.strip() else body.email.split("@")[0]
    db["profiles"].insert_one({
        "user_id": user_id,
        "email": body.email,
        "name": display_name,
    })

    token = _create_token(user_id, body.email)
    return AuthResponse(user_id=user_id, email=body.email, name=display_name, access_token=token)


@router.post("/login", response_model=AuthResponse)
def login(body: AuthRequest):
    db = get_db()

    user_doc = db["users"].find_one({"email": body.email})
    if not user_doc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password.")

    if not _verify_password(body.password, user_doc["password_hash"]):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password.")

    user_id = user_doc["user_id"]

    # Fetch display name
    prof = db["profiles"].find_one({"user_id": user_id})
    display_name = (prof or {}).get("name", "")

    token = _create_token(user_id, body.email)
    return AuthResponse(user_id=user_id, email=body.email, name=display_name, access_token=token)


@router.get("/me", response_model=MeResponse)
def get_me(user=Depends(get_current_user)):
    db = get_db()
    prof = db["profiles"].find_one({"user_id": user.id})
    if not prof:
        return MeResponse(user_id=user.id, email=user.email, name="")

    return MeResponse(
        user_id=user.id,
        email=user.email,
        name=prof.get("name", ""),
        phone_number=prof.get("phone_number", ""),
        level=prof.get("level", 12),
        coins=prof.get("coins", 1200),
        xp=prof.get("xp", 8400),
        heatmap=prof.get("heatmap", [0]*35),
        power_ups=prof.get("power_ups", [])
    )


@router.patch("/profile", response_model=MeResponse)
def update_profile(body: ProfileUpdate, user=Depends(get_current_user)):
    """Update profile: name and/or phone number."""
    db = get_db()
    
    update_data = {}
    if body.name is not None and body.name.strip():
        update_data["name"] = body.name.strip()
    if body.phone_number is not None and body.phone_number.strip():
        update_data["phone_number"] = body.phone_number.strip()
    
    if not update_data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No valid data to update.")

    db["profiles"].update_one(
        {"user_id": user.id},
        {"$set": update_data},
        upsert=True,
    )
    # Fetch final doc for response
    prof = db["profiles"].find_one({"user_id": user.id})
    return MeResponse(
        user_id=user.id,
        email=user.email,
        name=prof.get("name", ""),
        phone_number=prof.get("phone_number", ""),
        level=prof.get("level", 12),
        coins=prof.get("coins", 1200),
        xp=prof.get("xp", 8400),
        heatmap=prof.get("heatmap", [0]*35),
        power_ups=prof.get("power_ups", [])
    )
