import { NextResponse } from "next/server";
import { getOpSettings } from "@/core/openproject/openproject-client";

interface AllowedStatus {
  id: number;
  name: string;
}

interface StatusSchema {
  _embedded?: { allowedValues?: { id?: unknown; name?: unknown }[] };
  _links?: { allowedValues?: { href?: unknown; title?: unknown }[] };
}

/** Reads allowed statuses from a work-package form schema, embedded objects first, then links. */
function readAllowedStatuses(schema: StatusSchema | undefined): AllowedStatus[] {
  const embedded = schema?._embedded?.allowedValues;
  if (Array.isArray(embedded)) {
    return embedded.flatMap((status) =>
      typeof status.id === "number" && typeof status.name === "string" ? [{ id: status.id, name: status.name }] : [],
    );
  }

  const links = schema?._links?.allowedValues;
  if (!Array.isArray(links)) return [];
  return links.flatMap((link) => {
    const id = typeof link.href === "string" ? Number(link.href.match(/\/statuses\/(\d+)$/)?.[1]) : NaN;
    return Number.isSafeInteger(id) && id > 0 && typeof link.title === "string" ? [{ id, name: link.title }] : [];
  });
}

/**
 * Lists the statuses a work package may move to, as OpenProject's workflow allows for its type,
 * current status, and the API user's role. Includes the current status.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) <= 0) {
    return NextResponse.json({ error: "id must be a positive integer" }, { status: 400 });
  }

  const settings = await getOpSettings();
  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return NextResponse.json({ error: "Allowed statuses require a live OpenProject connection" }, { status: 409 });
  }

  const baseUrl = settings.instanceUrl.replace(/\/$/, "");
  const headers = {
    Authorization: `Basic ${Buffer.from(`apikey:${settings.apiToken}`).toString("base64")}`,
    "Content-Type": "application/json",
  };

  try {
    const current = await fetch(`${baseUrl}/api/v3/work_packages/${id}`, { headers, cache: "no-store" });
    if (!current.ok) {
      return NextResponse.json({ error: `OpenProject returned ${current.status} for work package ${id}` }, { status: 502 });
    }
    const { lockVersion } = (await current.json()) as { lockVersion?: unknown };

    // The edit form's schema carries the workflow-filtered status list without changing anything.
    const form = await fetch(`${baseUrl}/api/v3/work_packages/${id}/form`, {
      method: "POST",
      headers,
      cache: "no-store",
      body: JSON.stringify(typeof lockVersion === "number" ? { lockVersion } : {}),
    });
    if (!form.ok) {
      return NextResponse.json({ error: `OpenProject returned ${form.status} for the work package form` }, { status: 502 });
    }
    const body = (await form.json()) as { _embedded?: { schema?: { status?: StatusSchema } } };

    return NextResponse.json({ statuses: readAllowedStatuses(body._embedded?.schema?.status) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load allowed statuses" },
      { status: 500 },
    );
  }
}
