"use client";

/**
 * The help dialog layout shared by the PM analytics pages (Flow, Quality): every section's help
 * reads the same way — what it shows → how it is calculated → how to read it → good to know.
 * Each page keeps its own texts (flow-help.tsx, quality-help.tsx) next to the code they describe.
 */
import type { ReactNode } from "react";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";

export type SectionHelpContent = {
  title: string;
  description: string;
  how: ReactNode[];
  read?: ReactNode[];
  notes?: ReactNode[];
};

function HelpList({ heading, items }: Readonly<{ heading: string; items?: ReactNode[] }>) {
  if (!items?.length) return null;
  return (
    <section className="section-help__section space-y-1.5">
      <h3 className="section-help__heading text-xs font-semibold uppercase tracking-wide text-foreground">{heading}</h3>
      <ul className="section-help__list list-disc space-y-1 pl-5">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export function SectionHelp({ title, description, how, read, notes }: Readonly<SectionHelpContent>) {
  return (
    <ChartHelpDialog title={title} description={description}>
      <div className="section-help space-y-4 text-sm text-muted-foreground">
        <HelpList heading="How it is calculated" items={how} />
        <HelpList heading="How to read it" items={read} />
        {notes?.length ? (
          <div className="section-help__notes rounded-md bg-muted p-3 text-xs">
            <p className="mb-1 font-medium text-foreground">Good to know</p>
            <ul className="list-disc space-y-1 pl-4">
              {notes.map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </ChartHelpDialog>
  );
}

/** Emphasis inside help text. */
export const HelpEm = ({ children }: Readonly<{ children: ReactNode }>) => <span className="font-medium text-foreground">{children}</span>;
