/** A principal reference preserves identity separately from its display name. */
export type PrincipalRef =
  | { state: "known"; id: number; name: string; href: string }
  | { state: "unassigned" }
  | { state: "unknown" }
  | { state: "forbidden" };

/** Distinct roles associated with a work package or an observed event. */
export interface WorkPackagePrincipals {
  currentAssignee: PrincipalRef;
  author: PrincipalRef;
  responsible: PrincipalRef;
  actor?: PrincipalRef;
  assigneeAtEvent?: PrincipalRef;
}
