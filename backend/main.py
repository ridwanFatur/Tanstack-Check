"""
Backend playground for inspecting TanStack Query behavior.

The core idea: the server LOGS every request that actually reaches it
(see `GET /_log`). That lets the frontend prove:
  - you click "fetch" but no request shows up in the log -> served from cache
  - the request shows up in the log                     -> a real network call

Every response also carries a `served_at` + `request_id` unique per request.
If those values don't change in the UI, the data came from the cache.

Endpoints prefixed with `/_` (log, config, reset) are "control" endpoints
and are NOT logged, so the log only contains demo requests.

Logging: every API call prints a line in the terminal running uvicorn:
  - [request] one summary line per request (method, path, status, duration)
  - [<endpoint>] what the endpoint actually did (items returned, post created, ...)
Control endpoints (/_...) only log when they change something (config, reset, clear);
the /_log polling itself is DEBUG only. Use LOG_LEVEL=DEBUG to see it.

Run:  uv run uvicorn main:app --reload
      LOG_LEVEL=DEBUG uv run uvicorn main:app --reload
"""

import asyncio
import logging
import os
import threading
import time
from datetime import datetime
from typing import Optional
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# --------------------------------------------------------------------------
# Logging
# --------------------------------------------------------------------------
log = logging.getLogger("api")
log.setLevel(os.getenv("LOG_LEVEL", "INFO").upper())
_handler = logging.StreamHandler()
_handler.setFormatter(logging.Formatter("%(asctime)s.%(msecs)03d %(levelname)-7s %(message)s", "%H:%M:%S"))
log.addHandler(_handler)
log.propagate = False


# Our "[request]" line replaces uvicorn's access log (it adds duration + delay, and hides
# the /_log polling that would otherwise print every 700ms). Startup messages and errors
# from uvicorn are still shown.
logging.getLogger("uvicorn.access").setLevel(logging.WARNING)

app = FastAPI(title="TanStack Query Playground API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

lock = threading.Lock()


# --------------------------------------------------------------------------
# Models
# --------------------------------------------------------------------------
class Post(BaseModel):
    id: int
    title: str
    body: str
    tags: list[str] = []
    likes: int = 0
    version: int = 1
    created_at: str
    updated_at: str


class PostCreate(BaseModel):
    title: str = Field(min_length=1)
    body: str = ""
    tags: list[str] = []


class PostReplace(BaseModel):
    """PUT = replace the whole resource (all fields required)."""

    title: str = Field(min_length=1)
    body: str
    tags: list[str]


class PostPatch(BaseModel):
    """PATCH = change only some fields."""

    title: Optional[str] = Field(default=None, min_length=1)
    body: Optional[str] = None
    tags: Optional[list[str]] = None


class SearchBody(BaseModel):
    q: str = ""
    tags: list[str] = []
    sort: str = "newest"  # newest | oldest | likes


class Config(BaseModel):
    delay_ms: int = Field(default=600, ge=0, le=10_000)
    fail_mutations: bool = False


# --------------------------------------------------------------------------
# In-memory state
# --------------------------------------------------------------------------
config = Config()
posts: dict[int, Post] = {}
next_id = 1
request_log: list[dict] = []
request_counter = 0
flaky_counters: dict[str, int] = {}


def now_str() -> str:
    return datetime.now().strftime("%H:%M:%S.%f")[:-3]


def seed() -> None:
    global next_id
    posts.clear()
    next_id = 1
    samples = [
        ("Learning TanStack Query", "Query = read data, Mutation = change data.", ["react", "tanstack"]),
        ("staleTime vs gcTime", "staleTime: when data is considered stale. gcTime: when the cache is discarded.", ["tanstack", "cache"]),
        ("FastAPI is fast", "Pydantic + Starlette.", ["python", "fastapi"]),
        ("Optimistic update", "Update the UI first, roll back on failure.", ["tanstack", "ux"]),
        ("Invalidate after a mutation", "invalidateQueries marks queries stale, then refetches.", ["tanstack", "cache"]),
    ]
    for i in range(25):
        title, body, tags = samples[i % len(samples)]
        ts = now_str()
        posts[next_id] = Post(
            id=next_id,
            title=f"{title} #{next_id}",
            body=body,
            tags=tags,
            likes=(i * 7) % 13,
            created_at=ts,
            updated_at=ts,
        )
        next_id += 1


seed()


def meta() -> dict:
    """Per-request unique metadata -> proof of whether data came from the network."""
    return {"served_at": now_str(), "request_id": str(uuid4())[:8]}


def maybe_fail_mutation() -> None:
    if config.fail_mutations:
        log.warning("[fail_mutations] rejecting mutation with a simulated 500")
        raise HTTPException(status_code=500, detail="Simulated server error (fail_mutations = ON)")


def get_or_404(post_id: int) -> Post:
    post = posts.get(post_id)
    if not post:
        log.warning("[get_or_404] post %s not found", post_id)
        raise HTTPException(status_code=404, detail=f"Post {post_id} not found")
    return post


# --------------------------------------------------------------------------
# Middleware: artificial delay + request logging
# --------------------------------------------------------------------------
@app.middleware("http")
async def log_and_delay(request: Request, call_next):
    global request_counter
    path = request.url.path
    is_control = path.startswith("/_") or request.method == "OPTIONS" or path in ("/docs", "/openapi.json")

    if is_control:
        if request.method != "OPTIONS":
            log.debug("[control] %s %s", request.method, path)
        return await call_next(request)

    start = time.perf_counter()
    target = path + (f"?{request.url.query}" if request.url.query else "")
    # global delay so the "loading/fetching" states are visible in the UI
    delay = request.query_params.get("delay")
    delay_ms = int(delay) if delay and delay.isdigit() else config.delay_ms
    if delay_ms:
        await asyncio.sleep(delay_ms / 1000)

    try:
        response: Response = await call_next(request)
    except Exception:
        log.exception("[request] %s %s -> unhandled error", request.method, target)
        raise

    ms = round((time.perf_counter() - start) * 1000)
    level = logging.ERROR if response.status_code >= 500 else logging.WARNING if response.status_code >= 400 else logging.INFO
    log.log(level, "[request] %-6s %s -> %s in %dms (artificial delay %dms)", request.method, target, response.status_code, ms, delay_ms)

    with lock:
        request_counter += 1
        request_log.insert(
            0,
            {
                "n": request_counter,
                "time": now_str(),
                "method": request.method,
                "path": path,
                "query": request.url.query,
                "status": response.status_code,
                "ms": ms,
            },
        )
        del request_log[200:]
    return response


# --------------------------------------------------------------------------
# Control endpoints (not logged)
# --------------------------------------------------------------------------
@app.get("/_log")
def get_log():
    return {"total": request_counter, "items": request_log}


@app.delete("/_log")
def clear_log():
    global request_counter
    with lock:
        request_log.clear()
        request_counter = 0
    log.info("[clear_log] request log cleared")
    return {"ok": True}


@app.get("/_config")
def get_config():
    return config


@app.put("/_config")
def set_config(new: Config):
    global config
    log.info("[set_config] delay_ms=%d fail_mutations=%s", new.delay_ms, new.fail_mutations)
    config = new
    return config


@app.post("/_reset")
def reset():
    with lock:
        seed()
        flaky_counters.clear()
        request_log.clear()
    log.info("[reset] data re-seeded (%d posts), flaky counters and request log cleared", len(posts))
    return {"ok": True}


# --------------------------------------------------------------------------
# Demo endpoints
# --------------------------------------------------------------------------
@app.get("/")
def get_info():
    log.info("[get_info] returning server date")
    return {"date": datetime.now().strftime("%A, %d %B %Y, %H:%M:%S"), **meta()}


@app.get("/time")
def get_time():
    """For the polling demo (refetchInterval)."""
    log.info("[get_time] polled")
    return {"now": datetime.now().strftime("%H:%M:%S"), **meta()}


# ---------- READ ----------
@app.get("/posts")
def list_posts(
    q: str = "",
    page: int = Query(1, ge=1),
    limit: int = Query(5, ge=1, le=50),
):
    """Page-based pagination (fits useQuery + placeholderData)."""
    items = sorted(posts.values(), key=lambda p: p.id, reverse=True)
    if q:
        items = [p for p in items if q.lower() in p.title.lower()]
    total = len(items)
    start = (page - 1) * limit
    page_items = items[start : start + limit]
    log.info("[list_posts] q=%r page=%d limit=%d -> %d of %d posts", q, page, limit, len(page_items), total)
    return {
        "items": page_items,
        "page": page,
        "limit": limit,
        "total": total,
        "has_more": start + limit < total,
        **meta(),
    }


@app.get("/posts/infinite")
def list_posts_infinite(cursor: int = 0, limit: int = Query(5, ge=1, le=50)):
    """Cursor-based pagination (fits useInfiniteQuery)."""
    items = sorted(posts.values(), key=lambda p: p.id, reverse=True)
    chunk = items[cursor : cursor + limit]
    next_cursor = cursor + limit if cursor + limit < len(items) else None
    log.info("[list_posts_infinite] cursor=%d limit=%d -> %d posts, next_cursor=%s", cursor, limit, len(chunk), next_cursor)
    return {"items": chunk, "next_cursor": next_cursor, **meta()}


@app.get("/posts/{post_id}")
def get_post(post_id: int):
    post = get_or_404(post_id)
    log.info("[get_post] id=%d title=%r version=%d", post.id, post.title, post.version)
    return {**post.model_dump(), **meta()}


@app.post("/posts/search")
def search_posts(body: SearchBody):
    """
    A POST that only READS (it doesn't change data).
    Real-world examples: GraphQL, complex filters, a body too long for a URL.
    An endpoint like this CAN be used with useQuery -> the result IS CACHED.
    """
    items = list(posts.values())
    if body.q:
        items = [p for p in items if body.q.lower() in (p.title + p.body).lower()]
    if body.tags:
        items = [p for p in items if set(body.tags) & set(p.tags)]
    if body.sort == "likes":
        items.sort(key=lambda p: p.likes, reverse=True)
    elif body.sort == "oldest":
        items.sort(key=lambda p: p.id)
    else:
        items.sort(key=lambda p: p.id, reverse=True)
    log.info("[search_posts] body=%s -> %d matches", body.model_dump(), len(items))
    return {"items": items[:10], "total": len(items), "query": body, **meta()}


@app.get("/flaky")
def flaky(key: str = "default", fail_times: int = 2):
    """Fails the first `fail_times` calls for each key, then succeeds. For the retry demo."""
    with lock:
        count = flaky_counters.get(key, 0) + 1
        flaky_counters[key] = count
    if count <= fail_times:
        log.warning("[flaky] key=%r attempt #%d of %d planned failures -> 503", key, count, fail_times)
        raise HTTPException(status_code=503, detail=f"Failed (attempt #{count})")
    log.info("[flaky] key=%r attempt #%d -> success", key, count)
    return {"message": f"Succeeded on attempt #{count}", "attempt": count, **meta()}


@app.delete("/flaky")
def reset_flaky(key: str = "default"):
    flaky_counters.pop(key, None)
    log.info("[reset_flaky] key=%r counter reset", key)
    return {"ok": True}


# ---------- WRITE ----------
@app.post("/posts", status_code=201)
def create_post(data: PostCreate):
    global next_id
    maybe_fail_mutation()
    with lock:
        ts = now_str()
        post = Post(id=next_id, created_at=ts, updated_at=ts, **data.model_dump())
        posts[next_id] = post
        next_id += 1
    log.info("[create_post] created id=%d title=%r tags=%s (total %d posts)", post.id, post.title, post.tags, len(posts))
    return {**post.model_dump(), **meta()}


@app.put("/posts/{post_id}")
def replace_post(post_id: int, data: PostReplace):
    maybe_fail_mutation()
    with lock:
        post = get_or_404(post_id)
        updated = post.model_copy(
            update={**data.model_dump(), "version": post.version + 1, "updated_at": now_str()}
        )
        posts[post_id] = updated
    log.info("[replace_post] id=%d replaced -> title=%r version=%d", post_id, updated.title, updated.version)
    return {**updated.model_dump(), **meta()}


@app.patch("/posts/{post_id}")
def patch_post(post_id: int, data: PostPatch):
    maybe_fail_mutation()
    with lock:
        post = get_or_404(post_id)
        changes = data.model_dump(exclude_unset=True)
        updated = post.model_copy(
            update={**changes, "version": post.version + 1, "updated_at": now_str()}
        )
        posts[post_id] = updated
    log.info("[patch_post] id=%d changed %s -> version=%d", post_id, changes, updated.version)
    return {**updated.model_dump(), **meta()}


@app.post("/posts/{post_id}/like")
def like_post(post_id: int):
    """Non-idempotent mutation: calling it twice = likes go up by 2."""
    maybe_fail_mutation()
    with lock:
        post = get_or_404(post_id)
        post.likes += 1
        post.updated_at = now_str()
    log.info("[like_post] id=%d likes=%d", post_id, post.likes)
    return {**post.model_dump(), **meta()}


@app.delete("/posts/{post_id}", status_code=204)
def delete_post(post_id: int):
    maybe_fail_mutation()
    with lock:
        get_or_404(post_id)
        del posts[post_id]
    log.info("[delete_post] id=%d deleted (total %d posts)", post_id, len(posts))
    return Response(status_code=204)
