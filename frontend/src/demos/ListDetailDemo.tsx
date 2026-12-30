import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, keys, type PostList } from "../api";
import { Btn, Card, Code, Input, MetaLine, Note, PostRow, QueryState, Section } from "../components/ui";

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function ListDetailDemo() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const q = useDebounced(search, 400);
  const [keepPrev, setKeepPrev] = useState(true);
  const [prefetchNext, setPrefetchNext] = useState(false);
  const [useInitial, setUseInitial] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);

  const params = { page, limit: 5, q };

  // Each (page, q) combination = its own cache entry
  const list = useQuery({
    queryKey: keys.posts.list(params),
    queryFn: () => api.listPosts(params),
    staleTime: 10_000,
    placeholderData: keepPrev ? keepPreviousData : undefined,
  });

  // Prefetch the next page so clicking "Next" is instant
  useEffect(() => {
    if (prefetchNext && list.data?.has_more) {
      const next = { ...params, page: page + 1 };
      qc.prefetchQuery({ queryKey: keys.posts.list(next), queryFn: () => api.listPosts(next), staleTime: 10_000 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefetchNext, list.data, page, q, qc]);

  // Dependent query: only runs once a post is selected
  const detail = useQuery({
    queryKey: keys.posts.detail(selected ?? -1),
    queryFn: () => api.getPost(selected!),
    enabled: selected !== null,
    staleTime: 10_000,
    // Take the initial data from a list already in the cache -> no loading spinner
    initialData: useInitial
      ? () => {
          for (const [, d] of qc.getQueriesData<PostList>({ queryKey: keys.posts.lists })) {
            const found = d?.items.find((p) => p.id === selected);
            if (found) return { ...found, served_at: "(from list cache)", request_id: "-" };
          }
          return undefined;
        }
      : undefined,
    // Mark initialData as "as old as" the list data -> refetched once it is stale
    initialDataUpdatedAt: () => qc.getQueryState(keys.posts.list(params))?.dataUpdatedAt,
  });

  const prefetchDetail = (id: number) =>
    qc.prefetchQuery({ queryKey: keys.posts.detail(id), queryFn: () => api.getPost(id), staleTime: 10_000 });

  return (
    <Section
      title="2. GET with parameters: pagination, search, detail"
      subtitle={
        <>
          <Code>GET /posts?page&amp;q</Code> and <Code>GET /posts/:id</Code>. Parameters go into the queryKey → each combination gets its own cache entry.
        </>
      }
    >
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={keepPrev} onChange={(e) => setKeepPrev(e.target.checked)} /> placeholderData: keepPreviousData
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={prefetchNext} onChange={(e) => setPrefetchNext(e.target.checked)} /> prefetch next page
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={useInitial} onChange={(e) => setUseInitial(e.target.checked)} /> detail uses initialData from the list
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card title={`List — page ${page}`} right={<QueryState q={list} />}>
          <Input placeholder="search titles… (400ms debounce)" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full" />
          {list.isPending ? (
            <p className="text-sm text-slate-500">loading…</p>
          ) : list.isError ? (
            <p className="text-sm text-rose-600">{list.error.message}</p>
          ) : (
            <ul className={`divide-y divide-slate-100 ${list.isPlaceholderData ? "opacity-50" : ""}`}>
              {list.data.items.map((p) => (
                <li key={p.id} onMouseEnter={() => prefetchDetail(p.id)}>
                  <button className={`w-full cursor-pointer rounded px-1 text-left hover:bg-slate-50 ${selected === p.id ? "bg-blue-50" : ""}`} onClick={() => setSelected(p.id)}>
                    <PostRow title={p.title} sub={`id ${p.id} · ${p.likes} likes`} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between">
            <Btn disabled={page === 1} onClick={() => setPage((p) => p - 1)}>← Prev</Btn>
            <span className="text-xs text-slate-500">total {list.data?.total ?? "-"}</span>
            <Btn disabled={!list.data?.has_more || list.isPlaceholderData} onClick={() => setPage((p) => p + 1)}>Next →</Btn>
          </div>
          <MetaLine meta={list.data} />
        </Card>

        <Card title="Detail" right={selected !== null && <QueryState q={detail} />}>
          {selected === null ? (
            <p className="text-sm text-slate-400">Pick a post on the left. The detail query stays <Code>enabled: false</Code> until one is selected.</p>
          ) : detail.isPending ? (
            <p className="text-sm text-slate-500">loading…</p>
          ) : detail.isError ? (
            <p className="text-sm text-rose-600">{detail.error.message}</p>
          ) : (
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{detail.data.title}</p>
              <p className="text-slate-600">{detail.data.body}</p>
              <p className="text-xs text-slate-500">tags: {detail.data.tags.join(", ")} · likes {detail.data.likes} · v{detail.data.version}</p>
              <MetaLine meta={detail.data} />
            </div>
          )}
          <Btn onClick={() => setSelected(99999)}>try id 99999 (404)</Btn>
        </Card>
      </div>

      <div className="space-y-2">
        <Note kind="info">
          <b>Pagination:</b> Next → Prev → Next again: pages you've already opened show instantly from the cache (within the 10-second staleTime, no
          request). Turn off <Code>keepPreviousData</Code> → every move to a new page shows an empty loading state.
        </Note>
        <Note kind="info">
          <b>Search:</b> type "fast", clear it, type "fast" again → no request the second time. The debounce prevents 1 request per keystroke.
        </Note>
        <Note kind="info">
          <b>Prefetch on hover:</b> hover over a post title → the <Code>GET /posts/:id</Code> request runs before you click. Click = instant detail.
        </Note>
        <Note kind="warn">
          <b>4xx errors:</b> id 99999 → 404. In <Code>main.tsx</Code>, retry is set so 4xx errors are not retried (TanStack's default retries every error 3x).
        </Note>
      </div>
    </Section>
  );
}
