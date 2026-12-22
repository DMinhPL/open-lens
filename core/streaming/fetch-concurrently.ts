export type FetchOutcome<T> =
  | { status: "ok"; item: T; value: unknown }
  | { status: "failed"; item: T; error: unknown }
  | { status: "aborted"; item: T; error?: unknown };

export interface FetchConcurrentlyOptions {
  concurrency: number;
  signal?: AbortSignal;
  retries?: number;
  timeoutMs?: number;
}

export async function fetchConcurrently<T>(
  items: readonly T[],
  fetchOne: (item: T, signal: AbortSignal) => Promise<unknown>,
  options: FetchConcurrentlyOptions,
): Promise<FetchOutcome<T>[]> {
  const concurrency = Math.max(1, Math.floor(options.concurrency));
  const retries = Math.max(0, Math.floor(options.retries ?? 0));
  const outcomes: FetchOutcome<T>[] = new Array(items.length);
  let next = 0;

  const worker = async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      const item = items[index];
      if (options.signal?.aborted) {
        outcomes[index] = { status: "aborted", item };
        continue;
      }
      let lastError: unknown;
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (options.signal?.aborted) {
          outcomes[index] = { status: "aborted", item, error: lastError };
          break;
        }
        const controller = new AbortController();
        const abort = () => controller.abort(options.signal?.reason);
        options.signal?.addEventListener("abort", abort, { once: true });
        let timeout: ReturnType<typeof setTimeout> | undefined;
        let timedOut = false;
        try {
          if (options.timeoutMs !== undefined) timeout = setTimeout(() => { timedOut = true; controller.abort("timeout"); }, options.timeoutMs);
          const value = await fetchOne(item, controller.signal);
          outcomes[index] = timedOut ? { status: "failed", item, error: new Error("Fetch timed out") } : { status: "ok", item, value };
          break;
        } catch (error) {
          lastError = error;
          if (timedOut) {
            outcomes[index] = { status: "failed", item, error: new Error("Fetch timed out") };
            break;
          }
          if (options.signal?.aborted) {
            outcomes[index] = { status: "aborted", item, error };
            break;
          }
          if (attempt === retries) outcomes[index] = { status: "failed", item, error };
        } finally {
          if (timeout) clearTimeout(timeout);
          options.signal?.removeEventListener("abort", abort);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return outcomes;
}
