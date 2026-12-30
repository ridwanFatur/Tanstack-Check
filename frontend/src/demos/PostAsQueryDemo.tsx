import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, keys, type SearchBody } from "../api";
import { Btn, Card, Code, Input, MetaLine, MutationState, Note, QueryState, Section, Select } from "../components/ui";

const TAGS = ["tanstack", "cache", "react", "python", "fastapi", "ux"];

function SearchForm({ value, onChange }: { value: SearchBody; onChange: (b: SearchBody) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input placeholder="q" value={value.q} onChange={(e) => onChange({ ...value, q: e.target.value })} />
      <Select
        label="sort"
        value={value.sort}
        onChange={(sort) => onChange({ ...value, sort })}
        options={[
          { value: "newest", label: "newest" },
          { value: "oldest", label: "oldest" },
          { value: "likes", label: "likes" },
        ]}
      />
      <div className="flex flex-wrap gap-1">
        {TAGS.map((t) => (
          <label key={t} className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              checked={value.tags.includes(t)}
              onChange={(e) =>
                onChange({ ...value, tags: e.target.checked ? [...value.tags, t] : value.tags.filter((x) => x !== t) })
              }
            />
            {t}
          </label>
        ))}
      </div>
    </div>
  );
}

const initial: SearchBody = { q: "", tags: [], sort: "newest" };

export function PostAsQueryDemo() {
  const [form, setForm] = useState<SearchBody>(initial);
  // the submitted body; tags are sorted so ["a","b"] and ["b","a"] = the same key
  const [submitted, setSubmitted] = useState<SearchBody | null>(null);

  // A) POST via useQuery -> CACHED by queryKey (which contains the body)
  const asQuery = useQuery({
    queryKey: keys.posts.search(submitted ?? initial),
    queryFn: () => api.searchPosts(submitted!),
    enabled: submitted !== null,
    staleTime: 30_000,
  });

  // B) POST via useMutation -> NOT cached, every click = a new request
  const asMutation = useMutation({ mutationKey: ["search-mutation"], mutationFn: api.searchPosts });

  const normalized = { ...form, tags: [...form.tags].sort() };

  return (
    <Section
      title="3. A POST that only READS: cached or not?"
      subtitle={
        <>
          Endpoint <Code>POST /posts/search</Code> (a JSON body holding the filters). TanStack <b>doesn't care about the HTTP method</b>.
          What decides whether it's cached is <b>the hook you use</b>: <Code>useQuery</Code> vs <Code>useMutation</Code>.
        </>
      }
    >
      <Card title="Filter">
        <SearchForm value={form} onChange={setForm} />
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={() => setSubmitted(normalized)}>
            Search via useQuery
          </Btn>
          <Btn variant="primary" onClick={() => asMutation.mutate(normalized)}>
            Search via useMutation
          </Btn>
          <Btn onClick={() => { setSubmitted(normalized); asMutation.mutate(normalized); }}>Both</Btn>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        <Card title="A. useQuery({ queryKey: ['posts','search', body] })" right={submitted && <QueryState q={asQuery} />}>
          {!submitted ? (
            <p className="text-sm text-slate-400">not searched yet</p>
          ) : asQuery.isPending ? (
            <p className="text-sm text-slate-500">loading…</p>
          ) : asQuery.isError ? (
            <p className="text-sm text-rose-600">{asQuery.error.message}</p>
          ) : (
            <>
              <p className="text-sm">{asQuery.data.total} results · {asQuery.data.items.slice(0, 3).map((p) => p.title).join(", ")}…</p>
              <MetaLine meta={asQuery.data} />
            </>
          )}
        </Card>

        <Card title="B. useMutation({ mutationFn })" right={<MutationState m={asMutation} />}>
          {asMutation.isIdle ? (
            <p className="text-sm text-slate-400">not searched yet</p>
          ) : asMutation.isPending ? (
            <p className="text-sm text-slate-500">loading…</p>
          ) : asMutation.isError ? (
            <p className="text-sm text-rose-600">{asMutation.error.message}</p>
          ) : (
            <>
              <p className="text-sm">{asMutation.data?.total} results · {asMutation.data?.items.slice(0, 3).map((p) => p.title).join(", ")}…</p>
              <MetaLine meta={asMutation.data} />
            </>
          )}
        </Card>
      </div>

      <div className="space-y-2">
        <Note kind="info">
          <b>Try:</b> click "Both" several times with the same filters. Server Log: <b>useQuery sends only 1 request</b> (A's request_id stays the same for
          30 seconds), <b>useMutation sends a request on every click</b> (B's request_id always changes).
        </Note>
        <Note kind="info">
          Change the filters → search → restore the original filters → search: A shows instantly from the cache. Switch demo tabs and come back: A's
          result is still there (global cache), B's result is gone (mutation state belongs to the component).
        </Note>
        <Note kind="ok">
          <b>Conclusion:</b> a POST that <i>only reads</i> (search, GraphQL query, complex report/filter, a body too long for a URL) → use
          <Code>useQuery</Code> with the body in the queryKey, and it gets cached. A POST that <i>changes data</i> (create, like, checkout, send email) →
          <Code>useMutation</Code>: never cached, and must not be retried/refetched automatically because that can create duplicate data.
        </Note>
      </div>
    </Section>
  );
}
