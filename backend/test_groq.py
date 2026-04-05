"""
Test Groq LLM integration + smart_route pipeline (no browser, ASCII output only).
"""
import os, json, sys
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).parent / ".env")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

if not GROQ_API_KEY:
    print("[FAIL] GROQ_API_KEY missing from .env")
    sys.exit(1)

print(f"[OK] GROQ_API_KEY found ({GROQ_API_KEY[:12]}...)")

# Import helpers from smart_route
sys.path.insert(0, str(Path(__file__).parent))
from smart_route import (
    _SYSTEM, _build_user_message,
    SmartRouteRequest, RunSummary,
    SmartRouteResponse, Waypoint,
)

HISTORY = [
    RunSummary(title="Sector 7 Sweep", distance="5.2 km", time="42:10",
               speed="7.4 km/h", territory="+0.8 KM2", performance="Top 10% Pace", date="Yesterday"),
    RunSummary(title="Harbor Push", distance="12.1 km", time="1:15:20",
               speed="9.6 km/h", territory="+2.4 KM2", performance="Personal Best", date="2 days ago"),
]
req = SmartRouteRequest(history=HISTORY, location="Mumbai, India")
user_msg = _build_user_message(req)
print(f"\n[USER MSG PREVIEW]\n{user_msg[:300]}\n")

# Call Groq
from groq import Groq
client = Groq(api_key=GROQ_API_KEY)
print("[INFO] Calling Groq (llama-3.3-70b-versatile)...")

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
except Exception as e:
    print(f"[FAIL] Groq API call failed: {e}")
    sys.exit(1)

raw = chat.choices[0].message.content
print(f"\n[RAW LLM RESPONSE]\n{raw}\n")

# Parse & validate with Pydantic
try:
    data = json.loads(raw)
    waypoints = [Waypoint(name=w.get("name","Zone"), note=w.get("note","")) for w in data.get("waypoints",[])]
    result = SmartRouteResponse(
        narrative          = data.get("narrative",          "Let's push your limits today."),
        waypoints          = waypoints,
        estimated_distance = data.get("estimated_distance", "--"),
        estimated_points   = data.get("estimated_points",   "--"),
        zones_covered      = data.get("zones_covered",      "--"),
        activity_type      = data.get("activity_type",      "Run"),
    )
except Exception as e:
    print(f"[FAIL] Pydantic validation failed: {e}")
    sys.exit(1)

print("[OK] SmartRouteResponse validated successfully!\n")
print(f"  narrative          : {result.narrative}")
print(f"  activity_type      : {result.activity_type}")
print(f"  estimated_distance : {result.estimated_distance}")
print(f"  estimated_points   : {result.estimated_points}")
print(f"  zones_covered      : {result.zones_covered}")
print(f"  waypoints          :")
for wp in result.waypoints:
    print(f"    - {wp.name} :: {wp.note}")

print("\n[PASS] All checks passed. Groq + smart_route pipeline is working correctly!")
