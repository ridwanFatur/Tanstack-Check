import { useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, keys } from "../api";
import { Btn, Card, Code, MetaLine, Note, PostRow, QueryState, Section, Select } from "../components/ui";

function InfiniteCard() {
  const q = useInfiniteQuery({
    queryKey: keys.posts.infinite,
    queryFn: ({ pageParam }) => api.infinitePosts(pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_cursor ?? undefined, // undefined = no more pages
    staleTime: 30_000,
  });

  return (
    <Card title="useInfiniteQuery — GET /posts/infinite?cursor" right={<QueryState q={q} />}>
      <ul className="max-h-64 divide-y divide-slate-100 overflow-auto">
        {q.data?.pages.flatMap((pg, i) =>
          pg.items.map((p) => <PostRow key={p.id} title={p.title} sub={`page ${i + 1} · served ${pg.served_at}`} />),
        )}
      </ul>
      <div className="flex gap-2">
        <Btn variant="primary" onClick={() => q.fetchNextPage()} disabled={!q.hasNextPage || q.isFetchingNextPage}>
          {q.isFetchingNextPage ? "loading…" : q.hasNextPage ? "Load more" : "No more"}
        </Btn>
        <Btn onClick={() => q.refetch()}>refetch()</Btn>
      </div>
      <p className="text-xs text-slate-500">{q.data?.pages.length ?? 0} pages in 1 cache entry</p>
      <Note kind="info">
        Every page is stored in <b>one</b> cache entry. Load 3 pages, then click refetch → the server log shows 3 sequential requests
        (TanStack refetches every page so the cursors stay consistent). Use the <Code>maxPages</Code> option to cap it.
      </Note>
    </Card>
  );
}

function PollingCard() {
  const [interval, setIntervalMs] = useState<number | false>(2000);
  const [inBackground, setInBackground] = useState(false);
  const q = useQuery({
    queryKey: keys.time,
    queryFn: api.time,
    refetchInterval: interval,
    refetchIntervalInBackground: inBackground,
  });

  return (
    <Card title="Polling — refetchInterval" right={<QueryState q={q} />}>
      <div className="flex flex-wrap items-center gap-3">
        <Select<string>
          label="interval"
          value={String(interval)}
          onChange={(v) => setIntervalMs(v === "false" ? false : Number(v))}
          options={[
            { value: "false", label: "off" },
            { value: "1000", label: "1 second" },
            { value: "2000", label: "2 seconds" },
            { value: "5000", label: "5 seconds" },
          ]}
        />
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={inBackground} onChange={(e) => setInBackground(e.target.checked)} />
          keep polling while the browser tab is inactive
        </label>
      </div>
      <p className="font-mono text-2xl">{q.data?.now ?? "--:--:--"}</p>
      <MetaLine meta={q.data} />
      <Note kind="info">
        Good for data that other parties change (job status, notifications, prices). Switch browser tabs → polling stops (unless checked).
        Polled data is still cached: other components with the key <Code>["time"]</Code> use the same result.
      </Note>
    </Card>
  );
}

function RetryCard() {
  const qc = useQueryClient();
  const [retry, setRetry] = useState(3);
  const [failTimes, setFailTimes] = useState(2);
  const flakyKey = `retry-${retry}-${failTimes}`;

  const q = useQuery({
    queryKey: keys.flaky(flakyKey),
    queryFn: () => api.flaky(flakyKey, failTimes),
    enabled: false, // only runs via the button
    retry, // overrides the global default in main.tsx
    retryDelay: 700,
  });

  const run = async () => {
    await api.resetFlaky(flakyKey);
    await qc.resetQueries({ queryKey: keys.flaky(flakyKey) }); // return the state to its initial value
    q.refetch();
  };

  return (
    <Card title="Retry — GET /flaky (fails N times, then succeeds)" right={<QueryState q={q} />}>
      <div className="flex flex-wrap items-center gap-3">
        <Select label="server fails" value={failTimes} onChange={setFailTimes} options={[0, 1, 2, 4].map((v) => ({ value: v, label: `${v}x` }))} />
        <Select label="retry" value={retry} onChange={setRetry} options={[0, 1, 3].map((v) => ({ value: v, label: `${v}` }))} />
        <Btn variant="primary" onClick={run} disabled={q.isFetching}>
          {q.isFetching ? `trying… (failed ${q.failureCount}x)` : "Run"}
        </Btn>
      </div>
      {q.isError && <Note kind="bad">Gave up: {q.error.message}</Note>}
      {q.isSuccess && <Note kind="ok">{q.data.message}</Note>}
      <Note kind="info">
        Queries are retried automatically (3x by default, with exponential backoff). While retrying, <Code>status</Code> stays <Code>pending</Code> and
        <Code>failureCount</Code> goes up. <b>The default mutation retry = 0</b>: automatically repeating a POST create can create duplicate data.
      </Note>
    </Card>
  );
}

export function MoreDemo() {
  return (
    <Section title="6. Infinite query, polling, retry" subtitle="Other commonly used GET patterns.">
      <div className="grid gap-3 lg:grid-cols-2">
        <InfiniteCard />
        <div className="space-y-3">
          <PollingCard />
          <RetryCard />
        </div>
      </div>
    </Section>
  );
}
