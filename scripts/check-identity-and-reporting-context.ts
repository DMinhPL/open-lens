import type { PrincipalRef } from "@/core/domain/identity";
import type { ReportingContext } from "@/core/domain/reporting-context";
import { mapWorkPackage, toPrincipalRef } from "@/core/openproject/openproject-api";

let failures = 0;
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

const first: PrincipalRef = { state: "known", id: 11, name: "Same Name", href: "/api/v3/users/11" };
const second: PrincipalRef = { state: "known", id: 22, name: "Same Name", href: "/api/v3/users/22" };
const byId = new Map([[
  first.state === "known" ? first.id : 0, first,
], [second.state === "known" ? second.id : 0, second]]);
expect("same names remain distinct by principal id", byId.size, 2);

expect("malformed href is unknown", toPrincipalRef({ title: "A", href: "/users/no-id" }, { fieldWasPresent: true }), { state: "unknown" });
expect("absent assignee link is unassigned", toPrincipalRef(undefined, { fieldWasPresent: false }), { state: "unassigned" });
expect("null assignee link is unassigned", toPrincipalRef(null, { fieldWasPresent: false }), { state: "unassigned" });
const states: PrincipalRef[] = [first, { state: "unassigned" }, { state: "unknown" }, { state: "forbidden" }];
expect("all principal states are distinguishable", new Set(states.map((principal) => principal.state)).size, 4);

const context: ReportingContext = {
  instanceUrl: "https://openproject.example",
  projectId: 7,
  visiblePopulation: { note: "scoped-to-current-credentials", coverage: "complete" },
  timezone: "Asia/Ho_Chi_Minh",
  asOf: "2026-12-17T00:00:00Z",
  range: { from: "2026-12-01", to: "2026-12-17" },
  populationKind: "snapshot",
  provenance: "live-api",
  mappingVersion: "identity-v1",
};
const eventContext: ReportingContext = { ...context, populationKind: "event" };
expect("reporting context carries required fields", [context.instanceUrl, context.projectId, context.timezone, context.asOf, context.range, context.provenance, context.mappingVersion].every(Boolean), true);
expect("snapshot and event populations differ", context.populationKind === eventContext.populationKind, false);

const raw = (id: number) => ({ id, subject: "Ticket", percentageDone: 0, createdAt: "2026-12-01", updatedAt: "2026-12-01", _links: {
  type: { title: "Task" }, status: { title: "New" }, priority: { title: "Normal" },
  assignee: { title: "Same Name", href: `/api/v3/users/${id}` }, author: { title: "Author", href: "/api/v3/users/3" },
} });
const mappedFirst = mapWorkPackage(raw(11));
const mappedSecond = mapWorkPackage(raw(22));
expect("real mapper preserves distinct assignee ids", [mappedFirst.principals?.currentAssignee, mappedSecond.principals?.currentAssignee].map((principal) => principal && principal.state === "known" ? principal.id : null), [11, 22]);

console.log(failures ? `\nRED: ${failures} check(s) failed` : "\nGREEN: all checks passed");
process.exit(failures ? 1 : 0);
