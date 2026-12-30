import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, FIRST_PAGE, keys, type Post } from "../api";
import { Btn, Card, Code, Input, MetaLine, Note, PostRow, QueryState, Section } from "../components/ui";
import { patchPostInCaches, removePostFromCaches, restoreSnapshot, snapshotPosts } from "../postCache";

export function UpdateDeleteDemo() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const list = useQuery({
    queryKey: keys.posts.list(FIRST_PAGE),
    queryFn: () => api.listPosts(FIRST_PAGE),
    staleTime: 30_000,
  });

  const detail = useQuery({
    queryKey: keys.posts.detail(selected ?? -1),
    queryFn: () => api.getPost(selected!),
    enabled: selected !== null,
    staleTime: 30_000,
  });

  const onError = (err: Error, _v: unknown, ctx?: { snapshot: ReturnType<typeof snapshotPosts> }) => {
    if (ctx) restoreSnapshot(qc, ctx.snapshot);
    setLastError(err.message);
  };

  // POST /posts/:id/like — OPTIMISTIC: the UI goes +1 right away, rolls back on failure
  const like = useMutation({
    mutationKey: ["like"],
    mutationFn: api.likePost,
    onMutate: async (id) => {
      setLastError(null);
      await qc.cancelQueries({ queryKey: keys.posts.all });
      const snapshot = snapshotPosts(qc);
      patchPostInCaches(qc, id, (p) => ({ ...p, likes: p.likes + 1 }));
      return { snapshot };
    },
    onError,
    // Sync with the real value from the server (no refetch)
    onSuccess: (post) => patchPostInCaches(qc, post.id, () => post),
  });

  // PATCH /posts/:id — wait for the server, then INVALIDATE (refetch)
  const patch = useMutation({
    mutationKey: ["patch"],
    mutationFn: ({ id, title }: { id: number; title: string }) => api.patchPost(id, { title }),
    onMutate: () => setLastError(null),
    onError: (e) => setLastError(e.message),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.posts.all }),
  });

  // PUT /posts/:id — wait for the server, then SET THE CACHE from the response (no refetch)
  const replace = useMutation({
    mutationKey: ["replace"],
    mutationFn: (p: Post) => api.replacePost(p.id, { title: p.title.toUpperCase(), body: p.body + " (replaced)", tags: ["replaced"] }),
    onMutate: () => setLastError(null),
    onError: (e) => setLastError(e.message),
    onSuccess: (post) => patchPostInCaches(qc, post.id, () => post),
  });

  // DELETE /posts/:id — OPTIMISTIC remove, roll back on failure, invalidate at the end
  const remove = useMutation({
    mutationKey: ["delete"],
    mutationFn: api.deletePost,
    onMutate: async (id) => {
      setLastError(null);
      await qc.cancelQueries({ queryKey: keys.posts.all });
      const snapshot = snapshotPosts(qc);
      removePostFromCaches(qc, id);
      if (selected === id) setSelected(null);
      return { snapshot };
    },
    onError,
    onSettled: () => qc.invalidateQueries({ queryKey: keys.posts.lists }), // page 1 needs to pull in the 6th item
  });

  return (
    <Section
      title="5. PUT / PATCH / DELETE / like: 3 ways to sync the cache"
      subtitle={
        <>
          Each button uses a different strategy. Watch <b>when the UI changes</b> (before/after the server answers) and <b>how many requests</b> show in the log.
        </>
      }
    >
      <div className="grid gap-2 text-sm md:grid-cols-3">
        <Note kind="ok"><b>♥ Like (POST)</b> & <b>Delete</b>: optimistic. The UI changes right away, rolls back on error.</Note>
        <Note kind="info"><b>Rename (PATCH)</b>: wait for success → <Code>invalidateQueries</Code> → refetch.</Note>
        <Note kind="info"><b>Replace (PUT)</b>: wait for success → <Code>setQueryData</Code> from the response. No refetch.</Note>
      </div>

      {lastError && <Note kind="bad">Mutation failed: {lastError} — the optimistic cache has been rolled back.</Note>}

      <div className="grid gap-3 md:grid-cols-2">
        <Card title="List page 1" right={<QueryState q={list} />}>
          <ul className="divide-y divide-slate-100">
            {list.data?.items.map((p) => (
              <PostRow
                key={p.id}
                title={
                  <button className="cursor-pointer text-left hover:underline" onClick={() => setSelected(p.id)}>
                    {p.title}
                  </button>
                }
                sub={`id ${p.id} · ♥ ${p.likes} · v${p.version}`}
                right={
                  <>
                    <Btn onClick={() => like.mutate(p.id)}>♥</Btn>
                    <RenameButton onRename={(title) => patch.mutate({ id: p.id, title })} pending={patch.isPending && patch.variables?.id === p.id} />
                    <Btn onClick={() => replace.mutate(p)} disabled={replace.isPending && replace.variables?.id === p.id}>PUT</Btn>
                    <Btn variant="danger" onClick={() => remove.mutate(p.id)}>✕</Btn>
                  </>
                }
              />
            ))}
          </ul>
          <MetaLine meta={list.data} />
        </Card>

        <Card title="Detail (separate cache: ['posts','detail',id])" right={selected !== null && <QueryState q={detail} />}>
          {selected === null ? (
            <p className="text-sm text-slate-400">click a post title</p>
          ) : detail.data ? (
            <div className="space-y-1 text-sm">
              <p className="font-semibold">{detail.data.title}</p>
              <p className="text-slate-600">{detail.data.body}</p>
              <p className="text-xs text-slate-500">♥ {detail.data.likes} · v{detail.data.version} · tags {detail.data.tags.join(", ")}</p>
              <MetaLine meta={detail.data} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">loading…</p>
          )}
          <Note kind="info">
            Like / PUT on the open post → the detail changes too, with no <Code>GET /posts/:id</Code> request, because the
            <Code>patchPostInCaches</Code> helper updates every cache entry that holds that post.
          </Note>
        </Card>
      </div>

      <Note kind="warn">
        <b>Try:</b> click ♥ 5x quickly → 5 POST requests (mutations are not deduped or cached). Turn on "all mutations fail", then ♥ / ✕ →
        the UI changes, then reverts (rollback). PATCH & PUT on error → the UI never changes, because they wait for the server.
      </Note>
    </Section>
  );
}

function RenameButton({ onRename, pending }: { onRename: (t: string) => void; pending: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  if (!editing)
    return (
      <Btn onClick={() => setEditing(true)} disabled={pending}>
        {pending ? "…" : "PATCH"}
      </Btn>
    );
  return (
    <form
      className="flex gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onRename(value.trim());
        setEditing(false);
        setValue("");
      }}
    >
      <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="new title" className="w-28" />
      <Btn type="submit" variant="primary">ok</Btn>
    </form>
  );
}
