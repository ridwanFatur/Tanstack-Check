import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, keys } from "../api";
import { Btn, Card, Code, MetaLine, Note, QueryState, Section, Select } from "../components/ui";

const timeOptions = [
  { value: 0, label: "0 (default)" },
  { value: 5_000, label: "5 seconds" },
  { value: 30_000, label: "30 seconds" },
  { value: Infinity, label: "Infinity" },
];

const gcOptions = [
  { value: 5_000, label: "5 seconds" },
  { value: 30_000, label: "30 seconds" },
  { value: 5 * 60_000, label: "5 minutes (default)" },
];

/** A component that calls useQuery with the SAME key. */
function Viewer({ name, staleTime, gcTime }: { name: string; staleTime: number; gcTime: number }) {
  const q = useQuery({ queryKey: keys.info, queryFn: api.info, staleTime, gcTime });
  return (
    <Card title={`Viewer ${name}`} right={<Btn onClick={() => q.refetch()}>refetch()</Btn>}>
      <QueryState q={q} />
      {q.isPending ? <p className="text-sm text-slate-500">first load…</p> : <p className="text-sm">{q.data?.date}</p>}
      <MetaLine meta={q.data} />
    </Card>
  );
}

export function BasicQueryDemo() {
  const qc = useQueryClient();
  const [staleTime, setStaleTime] = useState(0);
  const [gcTime, setGcTime] = useState(30_000);
  const [showA, setShowA] = useState(true);
  const [showB, setShowB] = useState(false);

  return (
    <Section
      title="1. GET + useQuery: what gets cached?"
      subtitle={
        <>
          Endpoint <Code>GET /</Code> with key <Code>["info"]</Code>. Watch the Server Log and Cache Inspector on the right.
        </>
      }
    >
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <Select label="staleTime" value={staleTime} options={timeOptions} onChange={setStaleTime} />
          <Select label="gcTime" value={gcTime} options={gcOptions} onChange={setGcTime} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={() => setShowA((v) => !v)}>
            {showA ? "Unmount" : "Mount"} Viewer A
          </Btn>
          <Btn variant="primary" onClick={() => setShowB((v) => !v)}>
            {showB ? "Unmount" : "Mount"} Viewer B
          </Btn>
          <Btn onClick={() => qc.invalidateQueries({ queryKey: keys.info })}>invalidateQueries</Btn>
          <Btn onClick={() => qc.fetchQuery({ queryKey: keys.info, queryFn: api.info, staleTime })}>
            fetchQuery (respects staleTime)
          </Btn>
          <Btn onClick={() => qc.prefetchQuery({ queryKey: keys.info, queryFn: api.info, staleTime })}>prefetchQuery</Btn>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {showA ? <Viewer name="A" staleTime={staleTime} gcTime={gcTime} /> : <Card title="Viewer A (unmounted)"><p className="text-sm text-slate-400">—</p></Card>}
        {showB ? <Viewer name="B" staleTime={staleTime} gcTime={gcTime} /> : <Card title="Viewer B (unmounted)"><p className="text-sm text-slate-400">—</p></Card>}
      </div>

      <div className="space-y-2">
        <Note kind="info">
          <b>Try this:</b> (1) Mount Viewer B while A is showing → B gets the data from the cache immediately, <b>with no loading</b>. With staleTime = 0
          the cached data is shown <i>while</i> it refetches in the background (stale-while-revalidate). With staleTime = 30 seconds → no request at all.
        </Note>
        <Note kind="info">
          (2) Unmount A & B → the query becomes <b>inactive</b> and the Cache Inspector shows a gc countdown. Mount again before it runs out = instant data
          from the cache. Once gcTime runs out = the cache is removed → loading from scratch (<Code>status: pending</Code>).
        </Note>
        <Note kind="info">
          (3) Mount A and B, then click invalidate → only <b>1</b> request (deduping: queries with the same key share one fetch).
        </Note>
        <Note kind="info">
          (4) Switch to another browser tab and come back → if the data is stale, it refetches automatically (<Code>refetchOnWindowFocus</Code>). With
          staleTime Infinity it never refetches.
        </Note>
        <Note kind="ok">
          <b>Summary:</b> <Code>staleTime</Code> = how long data counts as fresh (no request needed).
          <Code>gcTime</Code> = how long data <i>that no component is using</i> stays stored. <Code>refetch()</Code> always sends a request;
          <Code>fetchQuery</Code>/<Code>prefetchQuery</Code> only send one if the data is stale.
        </Note>
      </div>
    </Section>
  );
}
