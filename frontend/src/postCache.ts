import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { keys, type InfinitePage, type Post, type PostList, type PostWithMeta } from "./api";

/**
 * Helpers for changing the cache by hand (setQueryData / setQueriesData).
 * Used by optimistic updates & "update the cache from the mutation response".
 */

/** Replace one post in EVERY cached list (all pages & searches). */
export function patchPostInCaches(qc: QueryClient, id: number, fn: (p: Post) => Post) {
  qc.setQueriesData<PostList>({ queryKey: keys.posts.lists }, (old) =>
    old ? { ...old, items: old.items.map((p) => (p.id === id ? fn(p) : p)) } : old,
  );
  qc.setQueriesData<InfiniteData<InfinitePage>>({ queryKey: keys.posts.infinite }, (old) =>
    old
      ? { ...old, pages: old.pages.map((pg) => ({ ...pg, items: pg.items.map((p) => (p.id === id ? fn(p) : p)) })) }
      : old,
  );
  qc.setQueryData<PostWithMeta>(keys.posts.detail(id), (old) => (old ? { ...old, ...fn(old) } : old));
}

/** Remove one post from every cached list. */
export function removePostFromCaches(qc: QueryClient, id: number) {
  qc.setQueriesData<PostList>({ queryKey: keys.posts.lists }, (old) =>
    old ? { ...old, items: old.items.filter((p) => p.id !== id), total: old.total - 1 } : old,
  );
  qc.setQueriesData<InfiniteData<InfinitePage>>({ queryKey: keys.posts.infinite }, (old) =>
    old ? { ...old, pages: old.pages.map((pg) => ({ ...pg, items: pg.items.filter((p) => p.id !== id) })) } : old,
  );
  qc.removeQueries({ queryKey: keys.posts.detail(id) });
}

/** Snapshot of every "posts" cache entry -> for rollback if the mutation fails. */
export function snapshotPosts(qc: QueryClient) {
  return qc.getQueriesData({ queryKey: keys.posts.all });
}

export function restoreSnapshot(qc: QueryClient, snap: ReturnType<typeof snapshotPosts>) {
  for (const [key, data] of snap) qc.setQueryData(key, data);
}
