import { useEffect, useReducer } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Btn, Pill } from "./ui";

/**
 * When a query became "inactive" (0 observers).
 * Once it has been inactive for gcTime, it is removed from the cache (garbage collected).
 */
const inactiveSince = new Map<string, number>();

function useCacheSnapshot(qc: QueryClient) {
  // state = current time; every cache event / 500ms -> re-render with a fresh time
  const [now, rerender] = useReducer(() => Date.now(), 0);
  useEffect(() => {
    const qCache = qc.getQueryCache();
    for (const q of qCache.getAll()) {
      if (q.getObserversCount() === 0 && !inactiveSince.has(q.queryHash)) inactiveSince.set(q.queryHash, Date.now());
    }
    const unsubQ = qCache.subscribe((event) => {
      const q = event.query;
      if (event.type === "added" || event.type === "observerRemoved") {
        if (q.getObserversCount() === 0) inactiveSince.set(q.queryHash, Date.now());
      }
      if (event.type === "observerAdded") inactiveSince.delete(q.queryHash);
      if (event.type === "removed") inactiveSince.delete(q.queryHash);
      rerender();
    });
    const unsubM = qc.getMutationCache().subscribe(() => rerender());
    rerender();
    const t = setInterval(rerender, 500);
    return () => {
      unsubQ();
      unsubM();
      clearInterval(t);
    };
  }, [qc]);

  return {
    now,
    queries: qc
      .getQueryCache()
      .getAll()
      .filter((q) => !String(q.queryKey[0]).startsWith("_")),
    mutations: qc.getMutationCache().getAll(),
  };
}

const fmtMs = (ms: number) => (ms === Infinity ? "∞" : ms >= 60_000 ? `${Math.round(ms / 60_000)}m` : `${(ms / 1000).toFixed(1)}s`);

const ago = (t: number, now: number) => (t ? fmtMs(Math.max(0, now - t)) + " ago" : "-");

export function CacheInspector() {
  const qc = useQueryClient();
  const { now, queries, mutations } = useCacheSnapshot(qc);

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
        <div>
          <p className="text-sm font-semibold">Cache Inspector</p>
          <p className="text-[11px] text-slate-500">contents of the QueryCache & MutationCache in the browser</p>
        </div>
        <Btn
          variant="ghost"
          onClick={() => {
            qc.removeQueries({ type: "inactive", predicate: (q) => !String(q.queryKey[0]).startsWith("_") });
            qc.resetQueries({ predicate: (q) => !String(q.queryKey[0]).startsWith("_") });
            qc.getMutationCache().clear();
          }}
        >
          clear cache
        </Btn>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-xs">
        <div>
          <p className="mb-1 font-semibold text-slate-700">
            QueryCache <span className="font-normal text-slate-500">({queries.length} entries)</span>
          </p>
          {queries.length === 0 && <p className="text-slate-400">empty</p>}
          <ul className="space-y-1.5">
            {queries.map((q) => {
              const observers = q.getObserversCount();
              const since = inactiveSince.get(q.queryHash);
              const gcLeft = observers === 0 && since ? q.gcTime - (now - since) : null;
              return (
                <li key={q.queryHash} className="rounded border border-slate-200 p-1.5">
                  <p className="break-all font-mono text-[11px] text-slate-800">{q.queryHash}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Pill color={q.state.status === "success" ? "green" : q.state.status === "error" ? "red" : "amber"}>
                      {q.state.status}
                    </Pill>
                    {q.state.fetchStatus !== "idle" && <Pill color="blue">{q.state.fetchStatus}</Pill>}
                    <Pill color={q.isStale() ? "amber" : "green"}>{q.isStale() ? "stale" : "fresh"}</Pill>
                    {q.state.isInvalidated && <Pill color="red">invalidated</Pill>}
                    <Pill color={observers ? "blue" : "slate"}>
                      {observers ? `${observers} observer` : "inactive"}
                    </Pill>
                    {gcLeft !== null && (
                      <Pill color="red">gc in {gcLeft === Infinity ? "∞" : fmtMs(Math.max(0, gcLeft))}</Pill>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    data updated {ago(q.state.dataUpdatedAt, now)} · gcTime {fmtMs(q.gcTime)}
                  </p>
                  <div className="mt-1 flex gap-1">
                    <button className="cursor-pointer text-blue-600 hover:underline" onClick={() => qc.invalidateQueries({ queryKey: q.queryKey, exact: true })}>
                      invalidate
                    </button>
                    <span className="text-slate-300">·</span>
                    <button className="cursor-pointer text-blue-600 hover:underline" onClick={() => qc.refetchQueries({ queryKey: q.queryKey, exact: true })}>
                      refetch
                    </button>
                    <span className="text-slate-300">·</span>
                    <button className="cursor-pointer text-rose-600 hover:underline" onClick={() => qc.removeQueries({ queryKey: q.queryKey, exact: true })}>
                      remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <p className="mb-1 font-semibold text-slate-700">
            MutationCache <span className="font-normal text-slate-500">({mutations.length} entries)</span>
          </p>
          <p className="mb-1 text-[11px] text-slate-500">
            Only stores the mutation's <i>status</i>. Never reused as a cache: every <code>mutate()</code> = 1 new request.
          </p>
          <ul className="space-y-1">
            {mutations
              .slice(-8)
              .reverse()
              .map((m) => (
                <li key={m.mutationId} className="flex flex-wrap items-center gap-1 rounded border border-slate-200 p-1.5">
                  <span className="font-mono text-slate-500">#{m.mutationId}</span>
                  <span className="font-mono">{JSON.stringify(m.options.mutationKey ?? "(no key)")}</span>
                  <Pill color={m.state.status === "success" ? "green" : m.state.status === "error" ? "red" : "blue"}>
                    {m.state.status}
                  </Pill>
                  <span className="text-slate-400">{ago(m.state.submittedAt, now)}</span>
                </li>
              ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
