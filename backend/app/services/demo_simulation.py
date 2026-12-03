"""Shared state and server-side readings for the isolated demo monitor."""
import asyncio
import json
import logging
import math
import os
import random
import uuid
from datetime import datetime, timezone

try:
    from redis.asyncio import Redis
except ImportError:  # local fallback can work without Redis installed
    Redis = None

log = logging.getLogger(__name__)
REDIS_URL = os.getenv("REDIS_URL", "")
SESSION_KEY = "pregai:demo:session"
READINGS_KEY = "pregai:demo:readings"
CHANNEL = "pregai:demo:updates"
LOCK_KEY = "pregai:demo:generator"
_memory = {"session": None, "readings": []}
_memory_lock = asyncio.Lock()

try:
    _redis = Redis.from_url(REDIS_URL, decode_responses=True) if REDIS_URL and Redis else None
except Exception:
    log.exception("Invalid REDIS_URL; demo simulation storage is disabled")
    _redis = None


class RedisUnavailable(Exception):
    """Configured Redis could not be reached or used."""


def is_distributed():
    return _redis is not None


async def verify_storage():
    if os.getenv("RENDER") and not os.getenv("DEMO_TOKEN_SECRET"):
        raise RedisUnavailable("DEMO_TOKEN_SECRET is not configured")
    if REDIS_URL and not _redis:
        raise RedisUnavailable("redis package is not installed")
    if _redis:
        try:
            await _redis.ping()
        except Exception as exc:
            raise RedisUnavailable("Redis is unavailable") from exc
    elif os.getenv("RENDER") or os.getenv("ENVIRONMENT", "").lower() == "production":
        raise RedisUnavailable("REDIS_URL is required in production")


async def get_state():
    if not _redis:
        return _memory["session"], list(_memory["readings"])
    try:
        session, readings = await asyncio.gather(
            _redis.get(SESSION_KEY), _redis.lrange(READINGS_KEY, -300, -1)
        )
        return (json.loads(session) if session else None), [json.loads(x) for x in readings]
    except Exception as exc:
        raise RedisUnavailable("Unable to read demo state from Redis") from exc


def new_session():
    return {
        "id": f"DEMO-{uuid.uuid4().hex[:12].upper()}",
        "patientId": "DEMO-PATIENT",
        "startedAt": datetime.now(timezone.utc).isoformat(),
        "endedAt": None,
        "status": "initialized",
        "durationSeconds": 0,
        "connection": "demo",
        "mode": "demo",
        "pattern": None,
        "sequence": 0,
    }


async def initialize_session():
    candidate = new_session()
    if _redis:
        # Concurrent devices either get the existing usable session or create exactly one.
        script = """
        local old = redis.call('GET', KEYS[1])
        if old then
          local s = cjson.decode(old)
          if s.status == 'initialized' or s.status == 'active' or s.status == 'paused' then return old end
        end
        redis.call('DEL', KEYS[2])
        local fresh = ARGV[1]
        redis.call('SET', KEYS[1], fresh)
        redis.call('PUBLISH', KEYS[3], cjson.encode({type='session', session=cjson.decode(fresh)}))
        return fresh
        """
        try:
            raw = await _redis.eval(script, 3, SESSION_KEY, READINGS_KEY, CHANNEL, json.dumps(candidate))
            return json.loads(raw)
        except Exception as exc:
            raise RedisUnavailable("Unable to initialize demo session in Redis") from exc
    async with _memory_lock:
        old = _memory["session"]
        if old and old["status"] in ("initialized", "active", "paused"):
            return old
        _memory["session"] = candidate
        _memory["readings"] = []
        return candidate


async def change_session(session_id: str, action: str):
    if action not in ("start", "stop"):
        raise ValueError("Unsupported demo session action")
    if _redis:
        script = """
        local raw = redis.call('GET', KEYS[1])
        if not raw then return '-1' end
        local s = cjson.decode(raw)
        if s.id ~= ARGV[1] then return '-1' end
        if ARGV[2] == 'start' then
          if s.status == 'completed' or s.status == 'aborted' then return '-2' end
          s.status = 'active'
          s.endedAt = cjson.null
        else
          s.status = 'completed'
          s.endedAt = ARGV[3]
        end
        local updated = cjson.encode(s)
        redis.call('SET', KEYS[1], updated)
        redis.call('PUBLISH', KEYS[2], cjson.encode({type='session', session=s}))
        return updated
        """
        try:
            raw = await _redis.eval(
                script, 2, SESSION_KEY, CHANNEL, session_id, action,
                datetime.now(timezone.utc).isoformat(),
            )
        except Exception as exc:
            raise RedisUnavailable("Unable to update demo session in Redis") from exc
        if raw == "-1":
            return None
        if raw == "-2":
            return {"error": "completed"}
        return json.loads(raw)
    async with _memory_lock:
        session = _memory["session"]
        if not session or session["id"] != session_id:
            return None
        if action == "start":
            if session["status"] in ("completed", "aborted"):
                return {"error": "completed"}
            session.update(status="active", endedAt=None)
        else:
            session.update(status="completed", endedAt=datetime.now(timezone.utc).isoformat())
        return dict(session)


def make_reading(session):
    sequence = int(session.get("sequence", 0)) + 1
    pattern = session.get("pattern") or random.choice(("NORMAL", "WARNING", "CRITICAL"))
    age = float(sequence)
    rng = random.Random(f"pregai-demo:{session['id']}:{sequence}")
    baseline = 0.45 + rng.uniform(-0.035, 0.035)
    if pattern == "WARNING":
        baseline += min(0.7, age * 0.008) + (0.45 if sequence % 17 == 0 else 0)
    elif pattern == "CRITICAL":
        baseline += (1.25 + rng.random() * 0.65) if sequence % 6 < 3 else rng.uniform(-0.1, 0.2)

    stamp = datetime.now(timezone.utc).isoformat()
    points = []
    for index in range(20):
        timestamp = (sequence - 1) + index / 20
        wave = baseline * math.sin(2 * math.pi * 0.42 * timestamp) + 0.12 * math.sin(2 * math.pi * 1.1 * timestamp)
        for channel, gain in enumerate((1.0, 0.86, 0.72)):
            spike = (0.7 + rng.random() * 0.25) * (1 if index % 2 else -1) if pattern == "CRITICAL" and sequence % 6 < 3 else 0
            filtered = gain * wave + spike
            points.append({
                "t": timestamp,
                "channel": channel,
                "raw": filtered + rng.uniform(-0.035, 0.035),
                "filtered": filtered,
            })
    severity = "critical" if pattern == "CRITICAL" and sequence % 6 < 3 else (
        "warning" if pattern == "WARNING" and (sequence % 17 == 0 or age > 45) else "normal"
    )
    alert = "Critical threshold exceeded" if severity == "critical" else (
        "Elevated uterine activity" if severity == "warning" and sequence % 17 == 0 else None
    )
    return {
        "sessionId": session["id"], "sequence": sequence, "generatedAt": stamp,
        "pattern": pattern, "severity": severity, "points": points,
        "value": round(baseline, 3), "alert": alert,
    }


async def commit_reading(reading):
    """Atomically append only if this session is still active and sequence is next."""
    if _redis:
        script = """
        local raw = redis.call('GET', KEYS[1])
        if not raw then return 0 end
        local s = cjson.decode(raw)
        if s.id ~= ARGV[1] or s.status ~= 'active' then return 0 end
        if tonumber(s.sequence or 0) + 1 ~= tonumber(ARGV[2]) then return 0 end
        s.sequence = tonumber(ARGV[2])
        s.pattern = ARGV[3]
        s.durationSeconds = s.sequence
        local updated = cjson.encode(s)
        redis.call('SET', KEYS[1], updated)
        redis.call('RPUSH', KEYS[2], ARGV[4])
        redis.call('LTRIM', KEYS[2], -300, -1)
        redis.call('PUBLISH', KEYS[3], ARGV[5])
        redis.call('PUBLISH', KEYS[3], cjson.encode({type='session', session=s}))
        return 1
        """
        try:
            event = json.dumps({"type": "reading", "reading": reading})
            return bool(await _redis.eval(
                script, 3, SESSION_KEY, READINGS_KEY, CHANNEL,
                reading["sessionId"], reading["sequence"], reading["pattern"],
                json.dumps(reading), event,
            ))
        except Exception as exc:
            raise RedisUnavailable("Unable to store demo reading in Redis") from exc
    async with _memory_lock:
        session = _memory["session"]
        if not session or session["id"] != reading["sessionId"] or session["status"] != "active":
            return False
        if session["sequence"] + 1 != reading["sequence"]:
            return False
        session.update(sequence=reading["sequence"], pattern=reading["pattern"], durationSeconds=reading["sequence"])
        _memory["readings"].append(reading)
        _memory["readings"] = _memory["readings"][-300:]
        return True


async def subscribe():
    if not _redis:
        return None
    try:
        pubsub = _redis.pubsub()
        await pubsub.subscribe(CHANNEL)
        return pubsub
    except Exception as exc:
        raise RedisUnavailable("Unable to subscribe to demo updates") from exc


async def generator():
    delay = 0.5
    while True:
        try:
            if _redis:
                leader = await _redis.set(LOCK_KEY, uuid.uuid4().hex, nx=True, ex=1)
            else:
                leader = True
            if leader:
                session, _ = await get_state()
                if session and session["status"] == "active":
                    reading = make_reading(session)
                    await commit_reading(reading)
            delay = 0.5
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Demo simulation generator tick failed")
            delay = min(10.0, delay * 2)
        await asyncio.sleep(delay)
