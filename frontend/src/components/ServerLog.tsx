import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, keys } from "../api";
import { Btn } from "./ui";

const methodColor: Record<string, string> = {
  GET: "text-emerald-700",
  POST: "text-blue-700",
  PUT: "text-amber-700",
  PATCH: "text-purple-700",
  DELETE: "text-rose-700",
};

/**
 * List of requests that ACTUALLY reached the server.
 * If you click something and no new row appears here -> it was served from the cache.
 */
export function ServerLog() {
  const qc = useQueryClient();
  const { data, isError } = useQuery({
    queryKey: keys.log,
    queryFn: api.log,
    // back off to 5s while the backend is down, so the console isn't flooded with errors
    refetchInterval: (query) => (query.state.status === "error" ? 5000 : 700),
    retry: false,
    refetchIntervalInBackground: true,
  });
  const clear = useMutation({
    mutationFn: api.clearLog,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.log }),
  });

  const newest = data?.items[0]?.n ?? 0;

  return (
    <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-700 px-3 py-2">
        <div>
          <p className="text-sm font-semibold">Server Log</p>
          <p className="text-[11px] text-slate-400">requests that actually reached FastAPI</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-700 px-2 py-0.5 font-mono text-xs">total {data?.total ?? 0}</span>
          <Btn variant="ghost" className="!text-slate-300 hover:!bg-slate-700" onClick={() => clear.mutate()}>
            clear
          </Btn>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto font-mono text-[11px]">
        {isError && <p className="p-3 text-rose-300">Cannot reach the backend. Run uvicorn on port 8000 (retrying every 5s).</p>}
        {data?.items.length === 0 && <p className="p-3 text-slate-500">No requests yet.</p>}
        <table className="w-full">
          <tbody>
            {data?.items.map((r) => (
              <tr key={r.n} className={`border-b border-slate-800 ${newest - r.n < 1 ? "animate-pulse bg-slate-800" : ""}`}>
                <td className="px-2 py-0.5 text-slate-500">#{r.n}</td>
                <td className="px-1 text-slate-400">{r.time}</td>
                <td className={`px-1 font-bold ${methodColor[r.method] ?? ""}`}>
                  <span className="rounded bg-slate-100 px-1">{r.method}</span>
                </td>
                <td className="px-1 break-all">
                  {r.path}
                  {r.query && <span className="text-slate-500">?{r.query}</span>}
                </td>
                <td className={`px-1 ${r.status >= 400 ? "text-rose-400" : "text-emerald-400"}`}>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
