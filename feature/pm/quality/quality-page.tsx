'use client';
import { useState } from 'react';
import { useFilters } from '@/core/filters-context';
import { flowHistoryCoverageLabel } from '@/core/domain/coverage-label';
import { useQualityReportStream } from './use-quality-report-stream';
import {
  MemberTicketsDialog,
  type MemberTicketsSelection,
} from '@/feature/pm/components/member-tickets-dialog';
import type { ShowTickets } from '@/feature/pm/components/ticket-count-button';
import { StreamStatus } from '@/components/streaming/stream-status';
import { QualityBugBalanceCard } from './components/quality-bug-balance-card';
import { QualityBacklogCard } from './components/quality-backlog-card';
import { QualityResolutionCard } from './components/quality-resolution-card';
import { QualityReopenCard } from './components/quality-reopen-card';
import { QualityFirstPassCard } from './components/quality-first-pass-card';
import { QualityNotMeasurableCard } from './components/quality-not-measurable-card';
import {
  HistoryUnavailableNotice,
  ReportNotice,
} from '@/feature/pm/components/report-notices';

export default function QualityPage() {
  const { project, projects, dateRange } = useFilters();
  const projectId = project === 'all' ? null : Number(project);
  const state = useQualityReportStream(
    projectId && Number.isSafeInteger(projectId)
      ? { projectId, range: dateRange }
      : null,
  );
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(
    null,
  );
  const report = state.report;
  if (!projectId)
    return (
      <ReportNotice className='quality-page__no-project'>
        Select a specific project to view Quality Analytics.
      </ReportNotice>
    );
  if (state.error && !report)
    return (
      <StreamStatus
        pageClassName='quality-page__status'
        {...state}
        initialErrorLabel='Unable to load Quality Analytics'
      />
    );
  const loading = state.isLoading && !report;
  const coverage = flowHistoryCoverageLabel(report?.historyCoverage, {
    loading,
  });
  const historyUnavailable = Boolean(
    report?.historyCoverage &&
    report.historyCoverage.total > 0 &&
    report.historyCoverage.loaded === 0,
  );
  const projectName =
    projects.find((candidate) => candidate.id === projectId)?.name ??
    'Selected project';
  const showTickets: ShowTickets = (title, context, tickets, eventLabel) =>
    setSelection({
      memberName: title,
      columnLabel: context,
      tickets,
      eventLabel,
    });
  return (
    <div
      className='quality-page flex flex-col gap-6'
      aria-busy={
        state.isLoading || (!!report && !state.isComplete && !state.error)
      }
    >
      <StreamStatus
        pageClassName='quality-page__status'
        {...state}
        updatingLabel='Updating quality analytics'
      />
      <div className='quality-page__header'>
        <h1 className='quality-page__title text-xl font-semibold'>
          Quality Analytics
        </h1>
        <p className='quality-page__subtitle text-sm text-muted-foreground'>
          {projectName} · {dateRange.from} → {dateRange.to}
        </p>
      </div>
      <p className='quality-page__coverage text-xs text-muted-foreground'>
        {coverage.label}
        {coverage.detail ? ` (${coverage.detail})` : ''}
      </p>
      {historyUnavailable ? (
        <HistoryUnavailableNotice className='quality-page__history-warning'>
              Resolution time, reopen rate and first-pass acceptance need it. A
              zero below means “not measured”, not “no problems”.
        </HistoryUnavailableNotice>
      ) : null}
      <QualityBugBalanceCard
        created={report?.bugInflow ?? []}
        resolved={report?.resolvedBugInflow ?? []}
        loading={loading}
        onShowTickets={showTickets}
      />
      <section className='quality-page__bug-section grid gap-4 lg:grid-cols-2'>
        <QualityBacklogCard
          buckets={report?.bugBacklog ?? []}
          loading={loading}
          onShowTickets={showTickets}
        />
        <QualityResolutionCard
          resolvedCount={report?.resolvedBugCount}
          resolvedWeeks={report?.resolvedBugInflow ?? []}
          lead={report?.resolutionLeadTime}
          cycle={report?.cycleTime}
          loading={loading}
          onShowTickets={showTickets}
        />
      </section>
      <section className='quality-page__outcome-section grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'>
        <QualityFirstPassCard
          byType={report?.firstPass.byType}
          onShowTickets={showTickets}
        />
        <QualityReopenCard
          reopen={report?.reopen}
          onShowTickets={showTickets}
        />
      </section>
      <QualityNotMeasurableCard />
      {state.isLoading && report ? (
        <p className='quality-page__partial-notice text-xs text-muted-foreground'>
          Partial data — more work packages or history are loading.
        </p>
      ) : null}
      <MemberTicketsDialog
        selection={selection}
        onClose={() => setSelection(null)}
        description='Tickets behind the selected number or bar. Select a ticket number or subject to open it in OpenProject.'
      />
    </div>
  );
}
