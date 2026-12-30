# TanStack Query Playground

A small full-stack playground for seeing **what TanStack Query caches, when it refetches, and how to keep the cache in sync after mutations**: with proof from the server, not guesswork.

- **Backend:** FastAPI with an in-memory store. It offers every HTTP method (GET, POST, PUT, PATCH, DELETE) and records each request that actually reaches it.
- **Frontend:** React 19, Vite, TanStack Query v5 and Tailwind CSS v4. It has one demo per caching pattern, plus a live Server Log and Cache Inspector.

The main question it answers is **"is a POST cached?"** It depends on the hook, not the HTTP method:
- `useQuery` is cached by its `queryKey`, even when the request is a POST.
- `useMutation` is never cached.

The rest of the demos show which cases call for which approach.

---

## Quick start

You need Python 3.12+ and Node 20+.

```bash
# terminal 1: backend on http://127.0.0.1:8000
cd backend
pip install fastapi uvicorn         # or use your uv / conda environment
uv run uvicorn main:app --reload    # or: uvicorn main:app --reload

# terminal 2: frontend on http://localhost:5173
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

> The frontend calls `/api/...` on the Vite dev server, and Vite forwards that to `http://127.0.0.1:8000` (see `frontend/vite.config.ts`).
> Because the browser never connects to port 8000 directly, it keeps working on WSL even when Windows' `localhost:8000` is taken by another program or a `netsh portproxy` rule.

---

## How to tell "cache" from "network"

| Where | What it shows |
| --- | --- |
| **Server Log** (right panel, top) | Every request that actually reached FastAPI. You click something and no new row appears? It came from the cache. |
| **`served_at` / `request_id`** | Every response has them, and they are unique per request. If they don't change in the UI, the data is cached. |
| **Cache Inspector** (right panel, bottom) | The live QueryCache: fresh/stale, observer count, invalidated, and a **gc countdown** for inactive queries. Also the MutationCache. |
| **Browser console** | `[api] → GET /posts` / `[api] ← GET /posts 200 in 612ms` for every real network call. There's no log when data is served from the cache. |
| **Backend terminal** | `[request]` summary line + `[endpoint]` detail line for each call. |
| **React Query Devtools** | Floating button, bottom-left. |

The header controls let you set an **artificial server delay** (so loading and fetching states are visible), make **all mutations fail with a 500** (to test rollback), and **reset** the data and cache.

---

## The demos

| Tab | What it shows |
| --- | --- |
| **1. GET cache** | `staleTime` vs `gcTime`, mounting/unmounting observers, request deduping, `refetch()` vs `fetchQuery`/`prefetchQuery`, `refetchOnWindowFocus`. |
| **2. List & detail** | Each `(page, q)` is its own cache entry, `keepPreviousData`, prefetching the next page, prefetching on hover, `initialData` from the list cache, dependent queries (`enabled`), no retry on 404. |
| **3. POST as a query** | The same `POST /posts/search` called via `useQuery` (cached) and via `useMutation` (a request every click), side by side. |
| **4. POST create** | Four strategies after a create: do nothing, `invalidateQueries`, `setQueryData` from the response, optimistic update with rollback. Plus preventing double submits. |
| **5. PUT/PATCH/DELETE** | Like and delete: optimistic. PATCH: invalidate. PUT: write the response into every cache entry that holds the post. |
| **6. Infinite/poll/retry** | `useInfiniteQuery` (all pages refetched together), `refetchInterval` polling, retries against an endpoint that fails N times. |
| **Guide** | A use-case table: which hook, whether it's cached, and a suggested `staleTime`. |

> Switching tabs unmounts the demo, so its queries go **inactive**. Watch the gc countdown in the Cache Inspector, then come back before or after it runs out.

---

## Rules of thumb

- **Does the request change data on the server?** No: use `useQuery` (cached). Yes: use `useMutation` (not cached).
- Everything that affects the result (page, filters, id, request body) goes **into the `queryKey`**.
- **POST that only reads** (search, GraphQL query, complex report): `useQuery` with the body in the key.
- **POST that writes** (create, payment, login): `useMutation`. Don't retry automatically, and prevent double submits.
- **After a mutation**, pick one:
  - `invalidateQueries`: simplest and safest, costs one extra request.
  - `setQueryData` from the response: no extra request, but you must know exactly which entries are affected.
  - Optimistic update: fastest UX, for small actions that almost always succeed. It needs `cancelQueries`, a snapshot, a rollback in `onError` and an invalidate in `onSettled`.
- `staleTime` by data type:
  - Config: minutes up to `Infinity`.
  - Lists: 10–60 seconds.
  - Balance or stock: `0`.

**TanStack Query v5 defaults:**
- `staleTime: 0`
- `gcTime: 5 min`
- `retry: 3` for queries, `0` for mutations
- refetch on mount, window focus and reconnect, but only when the data is stale

This project changes one default: **4xx errors are not retried** (see `frontend/src/main.tsx`).

---

## API

Base URL: `http://127.0.0.1:8000` (from the browser: `/api`). Interactive docs at http://127.0.0.1:8000/docs.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Server date + meta |
| GET | `/time` | Current time (polling demo) |
| GET | `/posts?page=&limit=&q=` | Page-based list |
| GET | `/posts/infinite?cursor=&limit=` | Cursor-based list |
| GET | `/posts/{id}` | Detail (404 if missing) |
| POST | `/posts/search` | Read-only search with a JSON body `{ q, tags, sort }` |
| GET / DELETE | `/flaky?key=&fail_times=` | Fails N times then succeeds / reset its counter |
| POST | `/posts` | Create `{ title, body, tags }`, returns 201 |
| PUT | `/posts/{id}` | Replace (all fields required) |
| PATCH | `/posts/{id}` | Partial update |
| POST | `/posts/{id}/like` | Non-idempotent: +1 per call |
| DELETE | `/posts/{id}` | Delete, returns 204 |

The control endpoints below are left out of the Server Log:

| Method | Path | Purpose |
| --- | --- | --- |
| GET / DELETE | `/_log` | Read / clear the request log |
| GET / PUT | `/_config` | `{ delay_ms, fail_mutations }` |
| POST | `/_reset` | Re-seed 25 posts, clear the log and flaky counters |

The data lives in memory and resets whenever the backend restarts.

**Backend logging.** Each call prints to the uvicorn terminal. 2xx lines are INFO, 4xx are WARNING, 5xx are ERROR. Run with `LOG_LEVEL=DEBUG` to also see the `/_log` polling.

---

## Project structure

```
backend/
  main.py                  FastAPI app: models, in-memory store, logging, all endpoints
frontend/
  vite.config.ts           Tailwind + React plugins, /api proxy -> 127.0.0.1:8000
  src/
    main.tsx               QueryClient defaults + Devtools
    App.tsx                Tabs + side panels
    api.ts                 Types, fetch helper (console logging), API functions, query key factory
    postCache.ts           setQueryData helpers for optimistic updates & rollback
    components/
      ServerLog.tsx        Polls /_log
      CacheInspector.tsx   Subscribes to QueryCache / MutationCache
      ServerControls.tsx   Delay, fail mutations, reset
      ui.tsx               Small shared UI components
    demos/                 One file per tab
```

---

## Troubleshooting

- **The Server Log says "Cannot reach the backend".** Start uvicorn on port 8000. The panel keeps retrying every 5 seconds.
- **`ERR_CONNECTION_RESET` / `ERR_CONNECTION_REFUSED` in the console.** Make sure you opened the app through `http://localhost:5173` (the Vite proxy), not a build served from somewhere else.
- **WSL: `localhost:8000` doesn't work from Windows.** Check `netsh interface portproxy show all` in PowerShell. A rule on port 8000 sends traffic to the WSL IP, where uvicorn (bound to `127.0.0.1`) refuses it. The Vite proxy avoids this.
