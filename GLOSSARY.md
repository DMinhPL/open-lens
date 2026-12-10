# open-lens

A read-only dashboard over an OpenProject instance's work, used to spot delivery risk, throughput and workload across projects.

## Language

**Release Dev Date**:
The date by which a **Work Package** is planned to be released to development, as recorded on that Work Package in OpenProject.
_Avoid_: customField25, release date, due date

**Workflow Stage**:
A Cumulative Flow stage for Task and Bug work packages. The five stages are Backlog, Pending, In Progress, QC, and Done; their status mappings are defined in `core/domain/cfd-stages.ts`.
