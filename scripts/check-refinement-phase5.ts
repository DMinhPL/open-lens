// Regression checks for dashboard refinement Phase 5 (R11, D7): docs/plans/openlens-refinement-phase-0-audit.md.
// The GLOSSARY "Completion date" must describe what resolveCompletionDate does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveCompletionDate } from "@/core/domain/completion";
import type { StatusHistoryById, WorkPackage } from "@/core/domain/types";

const ticket = {
  id: 1, subject: "Fixture", type: "Task", status: "Done" as WorkPackage["status"], statusLabel: "Done", priority: "Normal",
  project: "fixture", assignee: "A", author: "A", createdAt: "2026-10-01T02:00:00Z",
  updatedAt: "2026-10-30T02:00:00Z", closedAt: "2026-10-29T02:00:00Z", percentDone: 100,
} satisfies WorkPackage;
const history: StatusHistoryById = new Map([[1, [
  { at: "2026-10-02T02:00:00Z", status: "In Progress" },
  { at: "2026-10-05T02:00:00Z", status: "Developed" }, // first completion
  { at: "2026-10-08T02:00:00Z", status: "Reopen" },
  { at: "2026-10-12T02:00:00Z", status: "Developed" }, // final run starts here
  { at: "2026-10-20T02:00:00Z", status: "Done" }, // still the same run
]]]);

const verified = resolveCompletionDate(ticket, history);
assert.equal(verified.source, "history");
assert.equal(verified.at, "2026-10-12T02:00:00Z", "completion = start of the final unbroken completed run");

const estimated = resolveCompletionDate(ticket, new Map());
assert.equal(estimated.source, "fallback", "without history the date is estimated");

const glossary = readFileSync("GLOSSARY.md", "utf8");
const entry = glossary.split("**Completion date**:")[1]?.split("\n\n")[0] ?? "";
assert.match(entry, /final uninterrupted run/, "GLOSSARY describes the final completed run (D7)");
assert.doesNotMatch(entry, /The first verified/, "GLOSSARY no longer says first transition (P11)");

console.log("GREEN: refinement phase 5 checks passed");
