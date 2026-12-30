import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, FIRST_PAGE, keys, type Post, type PostList } from "../api";
import { Btn, Card, Code, Input, MetaLine, MutationState, Note, PostRow, QueryState, Section } from "../components/ui";
import { restoreSnapshot, snapshotPosts } from "../postCache";

type Strategy = "none" | "invalidate" | "setQueryData" | "optimistic";

const strategies: { value: Strategy; label: string; desc: string }[] = [
  { value: "none", label: "Do nothing", desc: "The server changes, the cache doesn't know → the list stays old until it is stale & refetched." },
  { value: "invalidate", label: "invalidateQueries", desc: "Mark every ['posts'] query stale → active queries refetch right away (1 extra request)." },
  { value: "setQueryData", label: "setQueryData from the response", desc: "Put the new post from the response into the cache. No extra request." },
  { value: "optimistic", label: "Optimistic update", desc: "Shows in the list BEFORE the server answers. Rolls back on error, then invalidates." },
];

let counter = 1;

export function CreateDemo() {
  const qc = useQueryClient();
  const [strategy, setStrategy] = useState<Strategy>("invalidate");
  const [title, setTitle] = useState("New post");
  const [preventDouble, setPreventDouble] = useState(true);

  // staleTime Infinity so each strategy's effect is easy to see (the list never refetches on its own)
  const list = useQuery({
    queryKey: keys.posts.list(FIRST_PAGE),
    queryFn: () => api.listPosts(FIRST_PAGE),
    staleTime: Infinity,
  });

  const create = useMutation({
    mutationKey: ["createPost"],
    mutationFn: api.createPost,
    // the default mutation retry = 0. Don't raise it for a non-idempotent create!

    onMutate: async (vars) => {
      if (strategy !== "optimistic") return;
      // 1. Cancel in-flight refetches so they don't overwrite the optimistic data
      await qc.cancelQueries({ queryKey: keys.posts.lists });
      // 2. Save a snapshot for rollback
      const snapshot = snapshotPosts(qc);
      // 3. Write temporary data into the cache
      const temp: Post = { id: -Date.now(), likes: 0, version: 0, created_at: "", updated_at: "", ...vars };
      qc.setQueryData<PostList>(keys.posts.list(FIRST_PAGE), (old) =>
        old ? { ...old, items: [temp, ...old.items].slice(0, old.limit), total: old.total + 1 } : old,
      );
      return { snapshot };
    },

    onError: (_err, _vars, ctx) => {
      if (ctx?.snapshot) restoreSnapshot(qc, ctx.snapshot); // rollback
    },

    onSuccess: (newPost) => {
      if (strategy === "setQueryData") {
        qc.setQueryData<PostList>(keys.posts.list(FIRST_PAGE), (old) =>
          old ? { ...old, items: [newPost, ...old.items].slice(0, old.limit), total: old.total + 1 } : old,
        );
        qc.setQueryData(keys.posts.detail(newPost.id), newPost); // fill the detail cache too
        // Other posts queries (page 2, search, infinite) don't know about the new post yet:
        // mark them stale WITHOUT refetching now; they refetch when used again.
        qc.invalidateQueries({ queryKey: keys.posts.all, refetchType: "none" });
      }
      if (strategy === "invalidate") {
        return qc.invalidateQueries({ queryKey: keys.posts.all }); // return -> the mutation stays pending until the refetch finishes
      }
    },

    onSettled: () => {
      if (strategy === "optimistic") return qc.invalidateQueries({ queryKey: keys.posts.all });
    },
  });

  const submit = () => create.mutate({ title: `${title} ${counter++}`, body: "created from CreateDemo", tags: ["tanstack"] });

  return (
    <Section
      title="4. POST create + useMutation: not cached, so how does the list update?"
      subtitle={
        <>
          <Code>POST /posts</Code> changes data on the server. Mutations are <b>never cached</b>: 2 clicks = 2 requests = 2 posts. The challenge is
          syncing the other queries' caches after the mutation.
        </>
      }
    >
      <Card title="Strategy after a successful create">
        <div className="grid gap-2 md:grid-cols-2">
          {strategies.map((s) => (
            <label key={s.value} className={`flex cursor-pointer gap-2 rounded-lg border p-2 text-sm ${strategy === s.value ? "border-blue-500 bg-blue-50" : "border-slate-200"}`}>
              <input type="radio" checked={strategy === s.value} onChange={() => setStrategy(s.value)} />
              <span>
                <b>{s.label}</b>
                <br />
                <span className="text-xs text-slate-600">{s.desc}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          <Btn variant="primary" onClick={submit} disabled={preventDouble && create.isPending}>
            {create.isPending ? "Saving…" : "Create post"}
          </Btn>
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={preventDouble} onChange={(e) => setPreventDouble(e.target.checked)} />
            disable the button while pending (prevents double submit)
          </label>
        </div>
        <MutationState m={create} />
        {create.isError && <Note kind="bad">Error: {create.error.message} {strategy === "optimistic" && "→ cache rolled back"}</Note>}
        {create.data && <MetaLine meta={create.data} />}
      </Card>

      <Card title="List page 1 (staleTime: Infinity)" right={<QueryState q={list} />}>
        {list.isPending ? (
          <p className="text-sm text-slate-500">loading…</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.data?.items.map((p) => (
              <PostRow key={p.id} title={p.title} sub={p.id < 0 ? "⏳ optimistic (not saved by the server yet)" : `id ${p.id}`} dim={p.id < 0} />
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <Btn onClick={() => list.refetch()}>refetch list manually</Btn>
          <span className="text-xs text-slate-500">total {list.data?.total}</span>
        </div>
        <MetaLine meta={list.data} />
      </Card>

      <div className="space-y-2">
        <Note kind="info">
          <b>Try "Do nothing":</b> create → the Server Log shows the POST succeeded, but the list doesn't change. Click "refetch list manually" → only
          then does it appear. This is why you need invalidate / setQueryData.
        </Note>
        <Note kind="info">
          <b>Compare the request counts:</b> invalidate = <Code>POST</Code> + <Code>GET /posts</Code>. setQueryData = only <Code>POST</Code>.
          Optimistic = the item appears immediately (greyed out), then <Code>POST</Code> + <Code>GET</Code>.
        </Note>
        <Note kind="warn">
          <b>Try an error:</b> check "all mutations fail (500)" above, pick Optimistic, then create → the item appears, then disappears again (rollback).
          Turn off "disable the button while pending" and click 3x quickly → 3 POST requests, 3 posts created.
        </Note>
      </div>
    </Section>
  );
}
