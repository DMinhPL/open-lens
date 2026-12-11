// Read-only evidence for the Burnup vs CFD audit (docs/plans/burnup-cfd-reconciliation.md, step 0).
// Makes only GET requests and prints aggregate counts plus ticket IDs; never prints the token.
//
// Usage (PowerShell):
//   $env:OP_URL="https://proj.example"; $env:OP_TOKEN="<your API token>"; node scripts/audit-burnup-cfd-live.mjs <projectId>
// Usage (bash):
//   OP_URL=https://proj.example OP_TOKEN=<token> node scripts/audit-burnup-cfd-live.mjs <projectId>

const baseUrl = process.env.OP_URL?.replace(/\/$/, "");
const token = process.env.OP_TOKEN;
const projectId = process.argv[2];
if (!baseUrl || !token || !/^\d+$/.test(projectId ?? "")) {
  console.error("Set OP_URL and OP_TOKEN, and pass a numeric project id.");
  process.exit(2);
}
const auth = "Basic " + Buffer.from(`apikey:${token}`).toString("base64");

async function get(path) {
  const res = await fetch(baseUrl + path, { headers: { Authorization: auth, Accept: "application/hal+json" } });
  if (!res.ok) throw new Error(`GET ${path.split("?")[0]} -> ${res.status}`);
  return res.json();
}

// Same request shape as fetchWorkPackagesForProjectChunked: project filter only, every status.
const filters = encodeURIComponent(JSON.stringify([{ project: { operator: "=", values: [projectId] } }]));
const all = [];
for (let offset = 1; ; offset++) {
  const page = await get(`/api/v3/work_packages?offset=${offset}&pageSize=200&filters=${filters}`);
  all.push(...page._embedded.elements);
  if (all.length >= page.total || page._embedded.elements.length === 0) break;
}

const DONE = new Set(["developed", "done", "confirmed", "closed"]);
const EXCLUDED = new Set(["cancelled", "rejected"]);
const OLD_BURNUP_DONE = new Set(["done", "developed"]);
const taskBug = all.filter((w) => ["Task", "Bug"].includes(w._links.type?.title));
const status = (w) => (w._links.status?.title ?? "").trim();
const day = (iso) => iso.slice(0, 10);

const byStatus = {};
for (const w of taskBug) byStatus[status(w)] = (byStatus[status(w)] ?? 0) + 1;

const excluded = taskBug.filter((w) => EXCLUDED.has(status(w).toLowerCase()));
const done = taskBug.filter((w) => DONE.has(status(w).toLowerCase()));
const doneMissingFromOldBurnup = done.filter((w) => !OLD_BURNUP_DONE.has(status(w).toLowerCase()));

const doneByUpdatedDay = {};
for (const w of done) doneByUpdatedDay[day(w.updatedAt)] = (doneByUpdatedDay[day(w.updatedAt)] ?? 0) + 1;
const topDays = Object.entries(doneByUpdatedDay).sort((a, b) => b[1] - a[1]).slice(0, 8);

console.log(`Project ${projectId}: ${all.length} work packages, ${taskBug.length} Task/Bug`);
console.log("\nH3  Task/Bug by status:", byStatus);
console.log(`H3  Cancelled/Rejected Task/Bug (in Burnup total, not in CFD): ${excluded.length}`);
console.log(`H2  Finished Task/Bug: ${done.length}; of which Confirmed/Closed (missed by current Burnup): ${doneMissingFromOldBurnup.length}`);
console.log("H4  Finished Task/Bug grouped by updatedAt day (top 8):", Object.fromEntries(topDays));

// History availability: look at status changes in the activity journal of a few finished tickets.
const sample = [...done].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
console.log("\nHistory  status changes in activities for 5 recently updated finished tickets:");
for (const w of sample) {
  const acts = await get(`/api/v3/work_packages/${w.id}/activities`);
  const elements = acts._embedded?.elements ?? [];
  const statusChanges = elements.flatMap((a) =>
    (a.details ?? [])
      .filter((d) => /status/i.test(d.raw ?? d.format ?? ""))
      .map((d) => `${a.createdAt.slice(0, 16)} ${d.raw ?? ""}`),
  );
  const lastStatusChange = statusChanges.at(-1)?.slice(0, 16) ?? "none";
  console.log(`  #${w.id} ${status(w)} updatedAt=${w.updatedAt.slice(0, 16)} activities=${elements.length} statusChanges=${statusChanges.length} lastStatusChange=${lastStatusChange}`);
  for (const s of statusChanges) console.log(`      ${s}`);
}
