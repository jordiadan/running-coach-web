import type { Query, QueryCache, QueryFunctionContext } from "@tanstack/react-query";
import { onDeniedQueryCancellation } from "./api";

export function evictDeniedQuery(cache: QueryCache, query: Query<unknown, unknown>) {
  // Keep the error and retry state, but remove the last authorized result.
  query.setState({ data: undefined });
  if (query.queryKey[1] === "bootstrap") {
    // A denied portal gate also invalidates data loaded behind it.
    for (const otherQuery of cache.getAll()) {
      if (otherQuery !== query) cache.remove(otherQuery);
    }
  }
}

export function portalQuerySignal({ client, queryKey, signal }: QueryFunctionContext) {
  const cache = client.getQueryCache();
  const query = cache.find({ queryKey, exact: true });
  if (query) {
    // TanStack Query restores the previous state before aborting this signal.
    onDeniedQueryCancellation(signal, () => {
      if (cache.get(query.queryHash) === query) evictDeniedQuery(cache, query);
    });
  }
  return signal;
}
