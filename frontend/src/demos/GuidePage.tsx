import { Card, Code, Note, Section } from "../components/ui";

const rows: { method: string; example: string; hook: string; cache: string; staleTime: string; notes: string }[] = [
  { method: "GET", example: "User profile, category list, app config", hook: "useQuery", cache: "Yes", staleTime: "minutes–Infinity", notes: "Rarely changes → long staleTime, saves requests." },
  { method: "GET", example: "Post list, feed, paginated table", hook: "useQuery + keepPreviousData", cache: "Yes", staleTime: "10–60 seconds", notes: "Params (page, filters) go into the queryKey. Invalidate after mutations." },
  { method: "GET", example: "Infinite scroll / timeline", hook: "useInfiniteQuery", cache: "Yes (1 entry)", staleTime: "30 seconds+", notes: "Refetch = every page. Consider maxPages." },
  { method: "GET", example: "Item detail", hook: "useQuery (+ initialData from list)", cache: "Yes", staleTime: "same as list", notes: "Prefetch on hover so it feels instant." },
  { method: "GET", example: "Job status, notifications, live prices", hook: "useQuery + refetchInterval", cache: "Yes, but goes stale fast", staleTime: "0", notes: "Or WebSocket + setQueryData." },
  { method: "GET", example: "Balance, stock at checkout, sensitive data", hook: "useQuery", cache: "Minimal", staleTime: "0", notes: "Always revalidate; small gcTime. Don't trust cached data for transaction decisions." },
  { method: "POST", example: "Complex search/filter, GraphQL query, report", hook: "useQuery", cache: "Yes", staleTime: "same as GET", notes: "A POST that only reads = a query. The body goes into the queryKey." },
  { method: "POST", example: "Create post, register, upload", hook: "useMutation", cache: "No", staleTime: "-", notes: "Not idempotent: don't auto-retry, prevent double submit. Invalidate / setQueryData afterwards." },
  { method: "POST", example: "Like, add to cart, vote", hook: "useMutation + optimistic", cache: "No", staleTime: "-", notes: "Small, frequent actions → optimistic update + rollback." },
  { method: "POST", example: "Login, payment, send email/OTP", hook: "useMutation", cache: "No", staleTime: "-", notes: "Don't go optimistic. Wait for the server. After login/logout: qc.clear() or reset." },
  { method: "PUT/PATCH", example: "Edit profile, rename, update settings", hook: "useMutation", cache: "No", staleTime: "-", notes: "The response holds the latest data → setQueryData. Or invalidate if the effect is broad." },
  { method: "DELETE", example: "Delete an item", hook: "useMutation (+ optimistic)", cache: "No", staleTime: "-", notes: "Remove it from every cached list, removeQueries for its detail." },
];

const methodColor: Record<string, string> = {
  GET: "bg-emerald-100 text-emerald-800",
  POST: "bg-blue-100 text-blue-800",
  "PUT/PATCH": "bg-amber-100 text-amber-800",
  DELETE: "bg-rose-100 text-rose-800",
};

export function GuidePage() {
  return (
    <Section title="Guide: when should you cache?" subtitle="A summary of all the demos.">
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Core rules">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li>
              <b>useQuery = cached</b>, by <Code>queryKey</Code>. The HTTP method doesn't matter.
            </li>
            <li>
              <b>useMutation = not cached</b>. Every <Code>mutate()</Code> = 1 request. The MutationCache only stores status.
            </li>
            <li>
              The right question isn't "GET or POST?" but <b>"does this request change data on the server?"</b> If not → query. If yes → mutation.
            </li>
            <li>Everything that affects the result (page, filters, id, body) must be in the queryKey.</li>
          </ul>
        </Card>
        <Card title="TanStack Query v5 defaults">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li><Code>staleTime: 0</Code> → data is stale immediately; it is shown from the cache but refetched in the background.</li>
            <li><Code>gcTime: 5 minutes</Code> → a query with no observers is removed after 5 minutes.</li>
            <li><Code>refetchOnWindowFocus / OnMount / OnReconnect: true</Code> (only when stale).</li>
            <li><Code>retry: 3</Code> for queries, <Code>0</Code> for mutations.</li>
            <li>Simultaneous requests with the same key are deduped into 1.</li>
          </ul>
        </Card>
      </div>

      <Card title="After a mutation, pick a cache sync strategy">
        <div className="grid gap-2 text-sm md:grid-cols-3">
          <Note kind="info">
            <b>invalidateQueries</b> — the easiest & safest. Cost: 1 extra request. Use it when the mutation has broad effects (sorting, totals, derived
            data).
          </Note>
          <Note kind="info">
            <b>setQueryData from the response</b> — saves a request. Use it when the response already holds complete data and you know exactly which
            cache entries are affected.
          </Note>
          <Note kind="info">
            <b>Optimistic update</b> — the fastest UX. Use it for small actions that almost always succeed (like, toggle, reorder). Required:
            cancelQueries, snapshot, rollback onError, invalidate onSettled.
          </Note>
        </div>
      </Card>

      <Card title="Use cases">
        <div className="overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-2">Method</th>
                <th className="pr-2">Example</th>
                <th className="pr-2">Hook</th>
                <th className="pr-2">Cached?</th>
                <th className="pr-2">staleTime</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="align-top">
                  <td className="py-2 pr-2">
                    <span className={`rounded px-1.5 py-0.5 font-mono text-xs ${methodColor[r.method]}`}>{r.method}</span>
                  </td>
                  <td className="pr-2">{r.example}</td>
                  <td className="pr-2 font-mono text-xs">{r.hook}</td>
                  <td className={`pr-2 font-semibold ${r.cache.startsWith("Yes") ? "text-emerald-700" : r.cache === "No" ? "text-rose-700" : "text-amber-700"}`}>{r.cache}</td>
                  <td className="pr-2 text-xs">{r.staleTime}</td>
                  <td className="text-xs text-slate-600">{r.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </Section>
  );
}
