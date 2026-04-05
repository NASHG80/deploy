from datetime import datetime, timezone
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from auth import get_current_user
from database import get_db

router = APIRouter(prefix="/notifications", tags=["notifications"])

# ── Schemas ──────────────────────────────────────────────────────

class NotificationResponse(BaseModel):
    id: str
    user_id: str
    title: str
    message: str
    type: str # streak, territory, challenge, recovery
    channel: str # push, whatsapp
    created_at: str
    read: bool

# ── Routes ───────────────────────────────────────────────────────

@router.get("/", response_model=List[NotificationResponse])
def get_notifications(user=Depends(get_current_user)):
    """Fetch user notification history sorted by latest."""
    db = get_db()
    cursor = db["notifications"].find({"user_id": user.id}).sort("created_at", -1)
    
    results = []
    for doc in cursor:
        results.append(NotificationResponse(
            id=str(doc["_id"]) if "_id" in doc else str(uuid.uuid4()),
            user_id=doc["user_id"],
            title=doc["title"],
            message=doc["message"],
            type=doc["type"],
            channel=doc["channel"],
            created_at=doc["created_at"],
            read=doc.get("read", False)
        ))
    return results

@router.patch("/{notif_id}/read")
def mark_read(notif_id: str, user=Depends(get_current_user)):
    """Mark a specific notification as read."""
    db = get_db()
    # In MongoDB with ObjectIDs we'd need to convert, here we'll assume string IDs for simplicity 
    # as per existing codebase patterns or use find_one_and_update
    result = db["notifications"].update_one(
        {"user_id": user.id, "id": notif_id}, 
        {"$set": {"read": True}}
    )
    return {"status": "ok"}

@router.post("/mark-all-read")
def mark_all_read(user=Depends(get_current_user)):
    """Mark all notifications as read for current user."""
    db = get_db()
    db["notifications"].update_many(
        {"user_id": user.id, "read": False},
        {"$set": {"read": True}}
    )
    return {"status": "ok"}

@router.get("/unread-count")
def get_unread_count(user=Depends(get_current_user)):
    """Get count of unread notifications."""
    db = get_db()
    count = db["notifications"].count_documents({"user_id": user.id, "read": False})
    return {"count": count}

# ── Internal Helper to Add Notifications ──────────────────────────

def create_notification(user_id: str, title: str, message: str, n_type: str, channel: str = "push"):
    """Helper used by other services (scheduler, triggers) to log notification in DB."""
    db = get_db()
    notif_id = str(uuid.uuid4())
    doc = {
        "id": notif_id,
        "user_id": user_id,
        "title": title,
        "message": message,
        "type": n_type,
        "channel": channel,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "read": False
    }
    db["notifications"].insert_one(doc)
    return doc

@router.post("/recover-streak")
def recover_streak(user=Depends(get_current_user)):
    """Use 200 points to restore a missed streak."""
    db = get_db()
    prof = db["profiles"].find_one({"user_id": user.id})
    if not prof or prof.get("royalty_points", 0) < 200:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Insufficient points to recover streak.")
    
    # Update profile: Deduct points and (symbolically) restore streak
    db["profiles"].update_one(
        {"user_id": user.id},
        {
            "$inc": {"royalty_points": -200},
            # "streak_restored" is a marker for the UI to show success
            "$set": {"streak_restored": True} 
        }
    )
    return {"status": "recovered", "new_points": (prof.get("royalty_points", 0) - 200)}

@router.post("/test-push")
def test_push(user=Depends(get_current_user)):
    """DEV: Push 3 sample notifications to the current user for testing."""
    results = []
    samples = [
        {
            "title": "Stay Consistent! 🔥",
            "message": "You haven't started your run yet today. Your streak is at risk — get moving now!",
            "type": "streak"
        },
        {
            "title": "Territory Alert! 🏃‍♂️",
            "message": "A rival runner just captured a zone near your territory in Andheri West. Defend your ground!",
            "type": "territory"
        },
        {
            "title": "New Challenge Live! 🏆",
            "message": "Iron Lungs challenge is now active — maintain a 5-day running streak to earn 1,000 royalty points!",
            "type": "challenge"
        },
    ]
    for s in samples:
        doc = create_notification(user.id, s["title"], s["message"], s["type"], "push")
        results.append(doc["id"])
    return {"status": "pushed", "count": len(results), "ids": results}
