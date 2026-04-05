import os
import requests
import json
from datetime import datetime, timezone
from typing import Optional, List
from sockets import manager
from notifications import create_notification
from database import get_db

# ── WhatsApp API Config (Mock/Twilio Template) ──────────────────
TWILIO_SID = os.getenv("TWILIO_ACCOUNT_SID", "AC_MOCK_SID")
TWILIO_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "MOCK_TOKEN")
WHATSAPP_FROM = os.getenv("WHATSAPP_FROM", "whatsapp:+14155238886") # Twilio Sandbox No.

async def send_whatsapp_message(to_phone: str, message_body: str):
    """
    Send WhatsApp message using Twilio Business API.
    """
    if "whatsapp:" not in to_phone:
        to_phone = f"whatsapp:{to_phone}"

    url = f"https://api.twilio.com/2010-04-01/Accounts/{TWILIO_SID}/Messages.json"
    data = {
        "From": WHATSAPP_FROM,
        "To": to_phone,
        "Body": message_body
    }
    try:
        response = requests.post(url, data=data, auth=(TWILIO_SID, TWILIO_TOKEN))
        result = response.json()
        print(f"[WHATSAPP SENT] To {to_phone} | Status: {result.get('status', 'unknown')}")
        return result
    except Exception as e:
        print(f"[WHATSAPP ERROR] {e}")
        return {"status": "error", "detail": str(e)}


# ── Unified Real-Time Trigger ────────────────────────────────────

async def notify_user(
    user_id: str, 
    title: str, 
    message: str, 
    n_type: str = "general", 
    channels: List[str] = ["push", "whatsapp"]
):
    """
    The master trigger to send a notification through all selected channels.
    n_type: streak, territory, challenge, recovery, broadcast
    """
    db = get_db()
    # 1. Store in Database History
    db_notif = create_notification(user_id, title, message, n_type, n_type)
    
    # Payload for WebSocket/In-app consumption
    payload = {
        "id": db_notif["id"],
        "title": title,
        "message": message,
        "type": n_type,
        "timestamp": db_notif["created_at"],
        "read": False
    }

    # 2. In-App Push (WebSockets)
    if "push" in channels:
        await manager.send_personal_message(payload, user_id)
        print(f"[PUSH SENT] {user_id}: {title}")

    # 3. WhatsApp (If phone number available)
    if "whatsapp" in channels:
        # Fetch user phone from database (if available in profile)
        prof = db["profiles"].find_one({"user_id": user_id})
        phone = prof.get("phone_number") if prof else None
        
        # Fallback to .env for demo purposes
        if not phone:
            phone = os.getenv("DEMO_WHATSAPP_PHONE")
            if phone: print(f"[WHATSAPP FALLBACK] Using ENV for {user_id}")
        
        if phone:
            await send_whatsapp_message(phone, f"*{title}*\n\n{message}")
        else:
            print(f"[WHATSAPP SKIP] No phone for {user_id}")

async def broadcast_notification(title: str, message: str, n_type: str = "broadcast"):
    """Useful for marathon alerts or global challenges."""
    db = get_db()
    users = db["users"].find({}) # Get all registered users
    
    # WebSocket Broadcast (Fastest)
    await manager.broadcast({
        "id": "global_notif",
        "title": title,
        "message": message,
        "type": n_type,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "read": False
    })
    
    # (Optional: Log for each user in history so they see it unread later)
    # Loop can be optimized by batch inserting for large userbases.
    for u in users:
        user_id = u["user_id"]
        create_notification(user_id, title, message, n_type, "push")
    
    print(f"[BROADCAST SENT] {title}")
