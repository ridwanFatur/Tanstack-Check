// Goes through the Vite dev-server proxy (see vite.config.ts) -> http://127.0.0.1:8000
export const API_URL = "/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
/** Every response carries this. If the values don't change -> the data came from the cache. */
export type Meta = { served_at: string; request_id: string };

export type Post = {
  id: number;
  title: string;
  body: string;
  tags: string[];
  likes: number;
  version: number;
  created_at: string;
  updated_at: string;
};

export type PostWithMeta = Post & Meta;

export type PostList = Meta & {
  items: Post[];
  page: number;
  limit: number;
  total: number;
  has_more: boolean;
};

export type InfinitePage = Meta & { items: Post[]; next_cursor: number | null };

export type SearchBody = { q: string; tags: string[]; sort: "newest" | "oldest" | "likes" };
export type SearchResult = Meta & { items: Post[]; total: number };

export type ListParams = { page: number; limit: number; q: string };

export type LogItem = {
  n: number;
  time: string;
  method: string;
  path: string;
  query: string;
  status: number;
  ms: number;
};

export type ServerConfig = { delay_ms: number; fail_mutations: boolean };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Fetch helper
// ---------------------------------------------------------------------------
// Browser console log for every real network call (control endpoints like /_log are skipped
// to avoid noise from polling). If TanStack serves from the cache, nothing is logged here.
const shouldLog = (path: string) => !path.startsWith("/_");

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const log = shouldLog(path);
  const start = performance.now();
  if (log) console.log(`%c[api] → ${method} ${path}`, "color:#2563eb", ...(body !== undefined ? [body] : []));

  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    // fetch only throws when the server can't be reached at all (not on 4xx/5xx)
    if (log) console.warn(`[api] ✕ ${method} ${path} — backend unreachable. Is uvicorn running on port 8000?`);
    throw new ApiError(0, "Backend unreachable");
  }

  const ms = Math.round(performance.now() - start);
  if (log) {
    const line = `[api] ← ${method} ${path} ${res.status} in ${ms}ms`;
    if (res.ok) console.log(`%c${line}`, "color:#059669");
    else console.warn(line);
  }

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const json = await res.json();
      detail = typeof json.detail === "string" ? json.detail : JSON.stringify(json.detail);
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, `${res.status}: ${detail}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

const qs = (params: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();

// ---------------------------------------------------------------------------
// API functions (one function per endpoint)
// ---------------------------------------------------------------------------
export const api = {
  // READ — fits useQuery
  info: () => request<Meta & { date: string }>("GET", "/"),
  time: () => request<Meta & { now: string }>("GET", "/time"),
  listPosts: (p: ListParams) => request<PostList>("GET", `/posts?${qs(p)}`),
  infinitePosts: (cursor: number) => request<InfinitePage>("GET", `/posts/infinite?${qs({ cursor, limit: 5 })}`),
  getPost: (id: number) => request<PostWithMeta>("GET", `/posts/${id}`),
  searchPosts: (body: SearchBody) => request<SearchResult>("POST", "/posts/search", body), // POST, but a READ
  flaky: (key: string, failTimes: number) =>
    request<Meta & { message: string; attempt: number }>("GET", `/flaky?${qs({ key, fail_times: failTimes })}`),
  resetFlaky: (key: string) => request<{ ok: true }>("DELETE", `/flaky?${qs({ key })}`),

  // WRITE — fits useMutation
  createPost: (data: { title: string; body: string; tags: string[] }) =>
    request<PostWithMeta>("POST", "/posts", data),
  replacePost: (id: number, data: { title: string; body: string; tags: string[] }) =>
    request<PostWithMeta>("PUT", `/posts/${id}`, data),
  patchPost: (id: number, data: Partial<Pick<Post, "title" | "body" | "tags">>) =>
    request<PostWithMeta>("PATCH", `/posts/${id}`, data),
  likePost: (id: number) => request<PostWithMeta>("POST", `/posts/${id}/like`),
  deletePost: (id: number) => request<void>("DELETE", `/posts/${id}`),

  // Control (not recorded in the server log)
  log: () => request<{ total: number; items: LogItem[] }>("GET", "/_log"),
  clearLog: () => request<{ ok: true }>("DELETE", "/_log"),
  getConfig: () => request<ServerConfig>("GET", "/_config"),
  setConfig: (c: ServerConfig) => request<ServerConfig>("PUT", "/_config", c),
  reset: () => request<{ ok: true }>("POST", "/_reset"),
};

// ---------------------------------------------------------------------------
// Query key factory
// Hierarchical structure -> invalidateQueries({ queryKey: keys.posts.all })
// hits EVERY query that starts with ["posts"] (list, detail, search, infinite).
// ---------------------------------------------------------------------------
export const keys = {
  info: ["info"] as const,
  time: ["time"] as const,
  flaky: (key: string) => ["flaky", key] as const,
  posts: {
    all: ["posts"] as const,
    lists: ["posts", "list"] as const,
    list: (p: ListParams) => ["posts", "list", p] as const,
    infinite: ["posts", "infinite"] as const,
    detail: (id: number) => ["posts", "detail", id] as const,
    search: (b: SearchBody) => ["posts", "search", b] as const,
  },
  // prefixed with "_" -> hidden from the Cache Inspector
  log: ["_log"] as const,
  config: ["_config"] as const,
};

/** First list page used by several demos (same key on purpose -> the cache is shared). */
export const FIRST_PAGE: ListParams = { page: 1, limit: 5, q: "" };
