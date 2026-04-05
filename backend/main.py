from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from auth import router as auth_router, get_current_user
from territories import router as territories_router
from grids import router as grids_router
from groups import router as groups_router
from community import router as community_router
from challenges import router as challenges_router
from notifications import router as notifications_router
from sockets import manager
from scheduler import start_scheduler
from smart_route import router as smart_route_router

app = FastAPI(
    title="10-Pointers API",
    description="FastAPI backend with MongoDB Atlas & JWT auth.",
    version="2.1.0", # Bump version for Notifications update
)

# ── CORS ────────────────────────────────────────────────────────
import os

# Allow specific Vercel domains via env, fallback to allowing all for testing.
# CAUTION: If allow_credentials is True, allow_origins cannot be ['*'] in strict browsers.
FRONTEND_URL = os.getenv("FRONTEND_URL", "*")
origins = [FRONTEND_URL] if FRONTEND_URL != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://.*\.vercel\.app" if FRONTEND_URL == "*" else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*", "ngrok-skip-browser-warning"],
)

# ── Startup Events ──────────────────────────────────────────────
@app.on_event("startup")
async def on_startup():
    start_scheduler()

# ── WebSocket for Real-Time Push ────────────────────────────────
@app.websocket("/ws/notifications")
async def websocket_notifications(websocket: WebSocket, token: str):
    """
    Connect to real-time notification stream.
    Token is required for auth.
    """
    try:
        # Simple manual JWT extraction since standard Depends 
        # doesn't work out-of-the-box for raw WebSockets in all cases.
        from auth import JWT_SECRET, JWT_ALGORITHM
        import jwt
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not user_id: raise Exception("Invalid token")
        
        await manager.connect(websocket, user_id)
        print(f"[WS CONNECT] User: {user_id}")
        
        while True:
            # Maintain connection, wait for client pings or just stay open.
            data = await websocket.receive_text() 
            
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)
    except Exception as e:
        print(f"[WS ERROR] {e}")
        await websocket.close()

# ── Routes ───────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok"}

app.include_router(auth_router)
app.include_router(territories_router)
app.include_router(grids_router)
app.include_router(groups_router)
app.include_router(community_router)
app.include_router(challenges_router)
app.include_router(notifications_router)

app.include_router(smart_route_router)
