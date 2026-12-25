import { redirect } from "next/navigation";

/** The Hierarchy page was replaced by the Story Map (spec @doc/specs/2026-12-25/story-map-parking-lot-diagram, D1–D2). */
export default function HierarchyRedirect() {
  redirect("/pm/stories");
}
