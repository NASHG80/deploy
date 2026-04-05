from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from datetime import datetime, timezone, timedelta
import asyncio
from database import get_db
from notification_service import notify_user

# ── Scheduler Instance ───────────────────────────────────────────
scheduler = BackgroundScheduler()

# ── 1. Evening Reminder (7 PM) ───────────────────────────────────
def check_evening_reminders():
    """
    Check if users have run today. 
    If not, send streak-at-risk notification.
    """
    db = get_db()
    users = db["users"].find({}) # Get all users
    
    # We'll use a simple approach: if no territory captured today, notify.
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    
    for u in users:
        user_id = u["user_id"]
        # Check if user has any territory completion today
        has_run = db["territories"].find_one({
            "user_id": user_id,
            "completed_at": {"$gte": today_start.isoformat()}
        })
        
        if not has_run:
            asyncio.run(notify_user(
                user_id,
                "Streak at Risk! 🏃‍♂️",
                "Your streak is at risk. Go for a run now and keep it alive 💪",
                "streak"
            ))

# ── 2. Morning Behavior Reminder ─────────────────────────────────
def check_behavioral_reminders():
    """
    Compares start time today vs yesterday.
    Uses 'last_run_start_time' from user profile.
    """
    db = get_db()
    # Find active runners who haven't run yet TODAY.
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    
    users = db["profiles"].find({
        "last_run_start_time": {"$ne": None} # Users with history
    })

    now = datetime.now(timezone.utc)
    
    for prof in users:
        user_id = prof["user_id"]
        
        # Check if already run today
        has_run = db["territories"].find_one({
            "user_id": user_id,
            "completed_at": {"$gte": today_start.isoformat()}
        })
        if has_run: continue
        
        # Compare current time with yesterday's start time ±30 min
        last_start_str = prof.get("last_run_start_time") # e.g. "07:30"
        if not last_start_str: continue
        
        target_h, target_m = map(int, last_start_str.split(":"))
        target_time = today_start + timedelta(hours=target_h, minutes=target_m)
        
        # If we are 30 mins PAST the target time and still no run:
        if now > (target_time + timedelta(minutes=30)):
            # Double check we haven't already sent a "morning" reminder today
            # (Checking history prevents spamming)
            already_sent = db["notifications"].find_one({
                "user_id": user_id,
                "type": "streak",
                "title": "Stay Consistent! 🔥",
                "created_at": {"$gte": today_start.isoformat()}
            })
            
            if not already_sent:
                asyncio.run(notify_user(
                    user_id,
                    "Stay Consistent! 🔥",
                    "You haven't started your run yet. Stay consistent and maintain your streak",
                    "streak"
                ))

# ── Startup & Config ─────────────────────────────────────────────

def start_scheduler():
    # 7 PM Daily - Evening Fallback
    scheduler.add_job(
        check_evening_reminders,
        CronTrigger(hour=19, minute=0), # 7 PM
        id="evening_reminder"
    )
    
    # Morning Behavioral - Every 15 mins
    scheduler.add_job(
        check_behavioral_reminders,
        "interval",
        minutes=15,
        id="behavioral_check"
    )
    
    scheduler.start()
    print("[SCHEDULER] Started background notification triggers.")
