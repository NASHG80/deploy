import requests
import uuid
from datetime import datetime, timezone
from pymongo import MongoClient

# Direct config
SID = "AC4c454c65ead9480e3c8b11ab01e88186"
TOKEN = "8532550ec151116ffbc00af1c393d6a9"
FROM_NUM = "whatsapp:+14155238886"
TO_NUM = "whatsapp:+917710881447"
MONGO = "mongodb+srv://coderdjsce0786_db_user:Mentorgiri@cluster0.mhbqglh.mongodb.net/netfit?retryWrites=true&w=majority"

title = "Mumbai Marathon 2026!"
message = "FitNet x Mumbai Marathon - 10K, 21K and Full Marathon on April 20th! Register now and earn 5,000 bonus royalty points. Lace up and own the city!"

# 1. Send WhatsApp via Twilio
print("Sending WhatsApp...")
url = f"https://api.twilio.com/2010-04-01/Accounts/{SID}/Messages.json"
body_text = f"*{title}*\n\n{message}"
r = requests.post(url, data={"From": FROM_NUM, "To": TO_NUM, "Body": body_text}, auth=(SID, TOKEN))
result = r.json()
print(f"Twilio response: {r.status_code}")
print(f"Status: {result.get('status', result.get('message', 'unknown'))}")
if "sid" in result:
    print(f"Message SID: {result['sid']}")

# 2. Save to DB for in-app history
print("\nSaving to DB...")
client = MongoClient(MONGO)
db = client["netfit"]
users = list(db["users"].find())
for u in users:
    db["notifications"].insert_one({
        "id": str(uuid.uuid4()),
        "user_id": u["user_id"],
        "title": title,
        "message": message,
        "type": "challenge",
        "channel": "whatsapp",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "read": False
    })
print(f"Done! Pushed to {len(users)} users in DB + WhatsApp sent to +917710881447")
client.close()
