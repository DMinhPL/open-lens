/**
 * Transient progress of the report streams that are running right now.
 *
 * RTK Query only stores a query's *result*, and only once the query finishes. A report stream
 * sends many frames before that, so the frames go here instead: how many work packages have
 * arrived, how many there are in total, and the report computed from them so far (`partial`).
 *
 * Lifecycle per stream key (see `core/api/report-stream-api.ts`):
 *   started → frameReceived × N → finished   (success or abort: the entry is removed)
 *                               → failed     (error: the entry stays, so the page can keep
 *                                             showing the partial report next to the error)
 *
 * Kept in Redux (not component state) so it survives re-renders and shows up in Redux DevTools
 * as readable `streamProgress/*` actions while debugging.
 */
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { openLensApi } from "@/core/api/api-slice";
import type { StreamFrame } from "./types";

export interface StreamProgress {
  receivedCount: number;
  totalCount: number;
  /** Report computed from the frames received so far; provisional until the stream finishes. */
  partial: unknown;
  /** True once the stream failed; `partial` is then the last report it managed to compute. */
  failed: boolean;
}

export type StreamProgressState = Record<string, StreamProgress>;

const initialState: StreamProgressState = {};

const streamProgressSlice = createSlice({
  name: "streamProgress",
  initialState,
  reducers: {
    started(state, action: PayloadAction<{ key: string }>) {
      state[action.payload.key] = { receivedCount: 0, totalCount: 0, partial: null, failed: false };
    },
    frameReceived(state, action: PayloadAction<{ key: string; frame: StreamFrame<unknown> }>) {
      const { key, frame } = action.payload;
      const entry = state[key];
      if (!entry) return;
      entry.receivedCount = frame.receivedCount;
      entry.totalCount = frame.totalCount;
      if (frame.data !== null) entry.partial = frame.data;
    },
    finished(state, action: PayloadAction<{ key: string }>) {
      delete state[action.payload.key];
    },
    failed(state, action: PayloadAction<{ key: string }>) {
      const entry = state[action.payload.key];
      if (entry) entry.failed = true;
    },
  },
  extraReducers: (builder) => {
    // A full API reset (e.g. after switching accounts) must not leave another user's partial reports behind.
    builder.addMatcher(openLensApi.util.resetApiState.match, () => initialState);
  },
  selectors: {
    selectStreamProgress: (state, key: string | null): StreamProgress | undefined =>
      key === null ? undefined : state[key],
  },
});

export const streamProgressActions = streamProgressSlice.actions;
export const { selectStreamProgress } = streamProgressSlice.selectors;
export default streamProgressSlice.reducer;
