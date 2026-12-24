/**
 * Client-side reader for the SSE responses produced by `createSseResponse` (`./sse.ts`).
 *
 * Plain async function, no React or Redux: it fetches `url`, parses each `data:` event into a
 * {@link StreamFrame}, hands every frame to `onFrame`, and resolves with the final (`done`) frame.
 * Uses `fetch` + `getReader()` instead of `EventSource` so the request can be aborted through
 * `signal` (EventSource can't cleanly stop the upstream work).
 *
 * Failures reject with {@link StreamError}: an `event: error` frame from the server, a non-2xx
 * response, or a stream that ends without a `done` frame. Aborting rejects with the fetch's own
 * `AbortError`; check `signal.aborted` to tell the two apart.
 */
import type { StreamFrame } from "./types";

export class StreamError extends Error {
  /** HTTP status when the request itself failed; undefined for errors reported inside the stream. */
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "StreamError";
    this.status = status;
  }
}

export interface ReadSseStreamOptions<TData> {
  signal: AbortSignal;
  /** Called for every frame in arrival order, including the final one. */
  onFrame?: (frame: StreamFrame<TData>) => void;
}

/** Splits a text buffer into complete SSE events + the unfinished remainder. */
function splitEvents(buffer: string): { events: string[]; rest: string } {
  const events = buffer.replace(/\r\n/g, "\n").split("\n\n");
  return { events: events.slice(0, -1), rest: events.at(-1) ?? "" };
}

/** Extracts `{ isError, json }` from one raw SSE event, or `null` if it has no data line. */
function parseEvent(raw: string): { isError: boolean; json: string } | null {
  const dataLine = raw.split("\n").find((line) => line.startsWith("data:"));
  if (!dataLine) return null;
  const json = dataLine.slice("data:".length).trim();
  if (!json) return null;
  return { isError: raw.includes("event: error"), json };
}

export async function readSseStream<TData>(
  url: string,
  { signal, onFrame }: ReadSseStreamOptions<TData>,
): Promise<StreamFrame<TData>> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) {
    const message = await response.text().catch(() => "");
    throw new StreamError(message || `Request failed with status ${response.status}`, response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const { events, rest } = splitEvents(buffer);
    buffer = rest; // keep the half-received tail for the next read

    for (const raw of events) {
      const event = parseEvent(raw);
      if (!event) continue;
      if (event.isError) {
        const { error } = JSON.parse(event.json) as { error: string };
        throw new StreamError(error);
      }
      const frame = JSON.parse(event.json) as StreamFrame<TData>;
      onFrame?.(frame);
      if (frame.done) return frame;
    }
  }

  throw new StreamError("The stream ended before the report was complete");
}
