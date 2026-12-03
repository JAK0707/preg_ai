import asyncio
import hashlib
import hmac
import os
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.services import demo_simulation as sim

router = APIRouter(prefix="/demo", tags=["demo-simulation"])
bearer = HTTPBearer(auto_error=False)
DEMO_EMAIL = "demo@pregai.demo"
DEMO_PASSWORD = os.getenv("DEMO_ACCOUNT_PASSWORD", "demo1234")
TOKEN_SECRET = os.getenv("DEMO_TOKEN_SECRET", "local-demo-token-secret-change-in-production").encode()
TOKEN = "pregai-demo-" + hmac.new(TOKEN_SECRET, DEMO_EMAIL.encode(), hashlib.sha256).hexdigest()


async def require_demo(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if not credentials or not hmac.compare_digest(credentials.credentials, TOKEN):
        raise HTTPException(status_code=401, detail="Demo account required")
    try:
        await sim.verify_storage()
    except sim.RedisUnavailable as exc:
        raise HTTPException(status_code=503, detail="Demo simulation storage is unavailable") from exc
    return {"id": "U-DEMO", "name": "PREG AI Demo", "email": DEMO_EMAIL, "role": "admin", "avatarInitials": "D", "isDemo": True}


class LoginBody(BaseModel):
    email: str
    password: str


class StartBody(BaseModel):
    sessionId: str


@router.post("/auth/login")
async def login(body: LoginBody):
    if body.email.lower() != DEMO_EMAIL or not hmac.compare_digest(body.password, DEMO_PASSWORD):
        raise HTTPException(status_code=401, detail="INVALID_CREDENTIALS")
    try:
        await sim.verify_storage()
    except sim.RedisUnavailable as exc:
        raise HTTPException(status_code=503, detail="Demo simulation storage is unavailable") from exc
    return {"user": {"id": "U-DEMO", "name": "PREG AI Demo", "email": DEMO_EMAIL, "role": "admin", "avatarInitials": "D", "isDemo": True}, "token": TOKEN}


@router.get("/auth/me")
async def me(user=Depends(require_demo)):
    return user


@router.post("/auth/logout")
async def logout(user=Depends(require_demo)):
    return {"ok": True}


@router.get("/session")
async def session(user=Depends(require_demo)):
    current, _ = await sim.get_state()
    return current


@router.post("/session")
async def initialize_session(user=Depends(require_demo)):
    return await sim.initialize_session()


@router.post("/start")
async def start(body: StartBody, user=Depends(require_demo)):
    current = await sim.change_session(body.sessionId, "start")
    if not current:
        raise HTTPException(404, "Initialize the demo session first")
    if current.get("error") == "completed":
        raise HTTPException(409, "Initialize a new session first")
    return current


@router.post("/stop")
async def stop(body: StartBody, user=Depends(require_demo)):
    current = await sim.change_session(body.sessionId, "stop")
    if not current:
        raise HTTPException(404, "Session not found")
    return current


@router.websocket("/stream")
async def stream(websocket: WebSocket, token: str = ""):
    if not hmac.compare_digest(token, TOKEN):
        await websocket.close(code=4401)
        return
    try:
        await sim.verify_storage()
        pubsub = await sim.subscribe()
    except sim.RedisUnavailable:
        await websocket.close(code=1013, reason="Demo storage unavailable")
        return
    await websocket.accept()
    try:
        current, readings = await sim.get_state()
        await websocket.send_json({"type": "snapshot", "session": current, "readings": readings})
        if not pubsub:
            # In-memory development fallback. Production deployments should configure Redis.
            while True:
                await asyncio.sleep(1)
                current, readings = await sim.get_state()
                await websocket.send_json({"type": "snapshot", "session": current, "readings": readings[-2:]})
        else:
            while True:
                message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                if message and message.get("data"):
                    await websocket.send_text(message["data"])
                else:
                    await websocket.send_json({"type": "heartbeat", "at": datetime.now(timezone.utc).isoformat()})
    except WebSocketDisconnect:
        pass
    except Exception:
        # Close transient Redis failures with a retryable code; browser clients reconnect.
        try:
            await websocket.close(code=1013, reason="Demo update stream unavailable")
        except RuntimeError:
            pass
    finally:
        if pubsub:
            try:
                await pubsub.unsubscribe(sim.CHANNEL)
                await pubsub.aclose()
            except Exception:
                pass
