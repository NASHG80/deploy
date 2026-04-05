import requests
import uuid
from datetime import datetime, timezone
from pymongo import MongoClient

# Config
SID = "AC4c454c65ead9480e3c8b11ab01e88186"
TOKEN = "8532550ec151116ffbc00af1c393d6a9"
FROM_NUM = "whatsapp:+14155238886"
TO_NUM = "whatsapp:+917710881447"
MONGO = "mongodb+srv://coderdjsce0786_db_user:Mentorgiri@cluster0.mhbqglh.mongodb.net/netfit?retryWrites=true&w=majority"

title = "Your Shoes Miss You"
message = "Your running shoes just filed a missing person report. Last seen: yesterday. Your streak is crying in the corner — don't let it die. Lace up and hit the road before 7 PM or lose it forever!"

# 1. WhatsApp
print("Sending WhatsApp streak reminder...")
url = f"https://api.twilio.com/2010-04-01/Accounts/{SID}/Messages.json"
r = requests.post(url, data={"From": FROM_NUM, "To": TO_NUM, "Body": f"*{title}* \n\n{message}"}, auth=(SID, TOKEN))
result = r.json()
print(f"Twilio: {r.status_code} | Status: {result.get('status', result.get('message', 'unknown'))}")

# 2. Save to DB
print("Saving to DB...")
client = MongoClient(MONGO)
db = client["netfit"]
for u in db["users"].find():
    db["notifications"].insert_one({
        "id": str(uuid.uuid4()),
        "user_id": u["user_id"],
        "title": title,
        "message": message,
        "type": "streak",
        "channel": "whatsapp",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "read": False
    })
print("Done! Streak reminder pushed to WhatsApp + in-app.")
client.close()
