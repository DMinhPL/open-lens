'use client';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useFilters } from '@/core/filters-context';
import { useFlowReportStream } from './use-flow-report-stream';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { flowHistoryCoverageLabel } from '@/core/domain/coverage-label';
import {
  MemberTicketsDialog,
  type MemberTicketsSelection,
} from '@/feature/pm/components/member-tickets-dialog';
import { StreamStatus } from '@/components/streaming/stream-status';
import { FlowAgingCard } from './components/flow-aging-card';
import { FlowSegmentCard } from './components/flow-segment-card';
import { FlowBalanceCard, FLOW_SERIES } from './components/flow-balance-card';
import { FlowTimeInStatusCard } from './components/flow-time-in-status-card';
import { FlowSectionHelp } from './components/flow-help';
import { FlowPendingCard } from './components/flow-pending-card';
import {
  TicketCountButton,
  uniqueTickets,
  type ShowTickets,
} from '@/feature/pm/components/ticket-count-button';
import type { MemberTicketRef } from '@/core/domain/types';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionSkeleton } from '@/feature/pm/components/section-skeleton';
import { ReportNotice } from '@/feature/pm/components/report-notices';

/** A KPI number that opens the tickets behind it; "View tickets" makes the action visible. */
function StatValue({
  value,
  tickets,
  title,
  context,
  onShow,
  loading = false,
}: Readonly<{
  loading?: boolean;
  value: number | undefined;
  tickets: MemberTicketRef[];
  title: string;
  context: string;
  onShow: ShowTickets;
}>) {
  if (value === undefined)
    return loading ? (
      <Skeleton className='flow-page__stat-skeleton h-9 w-16' />
    ) : (
      <div className='flow-page__stat-value text-3xl font-semibold'>—</div>
    );
  return (
    <div className='flow-page__stat-value-row flex items-baseline justify-between gap-2'>
      <TicketCountButton
        tickets={tickets}
        onShow={onShow}
        title={title}
        context={context}
        showIcon={false}
        className='flow-page__stat-value text-3xl font-semibold'
      >
        {value}
      </TicketCountButton>
      {tickets.length > 0 ? (
        <button
          type='button'
          onClick={() => onShow(title, context, tickets)}
          className='flow-page__stat-view text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
        >
          View tickets →
        </button>
      ) : null}
    </div>
  );
}
import type { FlowSegment } from '@/core/domain/flow-report';
const CycleTimeChart = dynamic(
  () =>
    import('@/feature/pm/components/cycle-time-chart').then(
      (module) => module.CycleTimeChart,
    ),
  { ssr: false },
);

export default function FlowPage() {
  const { project, projects, dateRange } = useFilters();
  const projectId = project === 'all' ? null : Number(project);
  const state = useFlowReportStream(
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
      <ReportNotice className='flow-page__no-project'>
        Select a specific project to view Flow Analytics.
      </ReportNotice>
    );
  if (state.error && !report)
    return (
      <StreamStatus
        pageClassName='flow-page__status'
        {...state}
        initialErrorLabel='Unable to load Flow Analytics'
      />
    );
  // Nothing streamed yet: show skeletons, not zeros that would read as "no tickets".
  const loading = !report;
  const coverage = flowHistoryCoverageLabel(report?.historyCoverage, {
    loading: state.isLoading && !report,
  });
  const selectSegment =
    (columnLabel: string) => (segment: FlowSegment, label: string) =>
      setSelection({ memberName: label, columnLabel, tickets: segment.tickets });
  const showTickets: ShowTickets = (title, context, tickets, eventLabel) =>
    setSelection({ memberName: title, columnLabel: context, tickets, eventLabel });
  // Current WIP = Aging rows + Start not observed (see computeFlowReport).
  const wipTickets = uniqueTickets([
    report?.aging ?? [],
    report?.startNotObservedTickets ?? [],
  ]);
  return (
    <div
      className='flow-page flex flex-col gap-6'
      aria-busy={
        state.isLoading || (!!report && !state.isComplete && !state.error)
      }
    >
      <StreamStatus
        pageClassName='flow-page__status'
        {...state}
        updatingLabel='Updating flow analytics'
      />
      <div className='flow-page__header'>
        <h1 className='flow-page__title text-xl font-semibold'>
          Flow Analytics
        </h1>
        <p className='flow-page__subtitle text-sm text-muted-foreground'>
          {projects.find((p) => p.id === projectId)?.name ?? 'Selected project'}
        </p>
      </div>
      <p className='flow-page__coverage text-xs text-muted-foreground'>
        {coverage.label}
        {coverage.detail ? ` (${coverage.detail})` : ''}
      </p>
      <section className='flow-page__kpi-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
        <Card className='flow-page__stat-card'>
          <CardHeader className='flow-page__card-header'>
            <CardTitle className='flow-page__stat-label text-sm'>
              Current WIP
            </CardTitle>
            <CardAction>
              <FlowSectionHelp topic='currentWip' />
            </CardAction>
          </CardHeader>
          <CardContent className='flow-page__card-content'>
            <StatValue
              value={report?.currentWip}
              tickets={wipTickets}
              title='Current WIP'
              context='Started, unfinished Task/Bug/Feedback'
              onShow={showTickets}
              loading={loading}
            />
            <p className='flow-page__stat-note text-xs text-muted-foreground'>
              Task/Bug/Feedback unfinished
            </p>
          </CardContent>
        </Card>
        <Card className='flow-page__stat-card'>
          <CardHeader className='flow-page__card-header'>
            <CardTitle className='flow-page__stat-label text-sm'>
              Start not observed
            </CardTitle>
            <CardAction>
              <FlowSectionHelp topic='startNotObserved' />
            </CardAction>
          </CardHeader>
          <CardContent className='flow-page__card-content'>
            <StatValue
              value={report?.startNotObserved}
              tickets={report?.startNotObservedTickets ?? []}
              title='Start not observed'
              context='In progress with no observed start'
              onShow={showTickets}
              loading={loading}
            />
            <p className='flow-page__stat-note text-xs text-muted-foreground'>
              Excluded from aging rows
            </p>
          </CardContent>
        </Card>
        <Card className='flow-page__stat-card'>
          <CardHeader className='flow-page__card-header'>
            <CardTitle className='flow-page__stat-label text-sm'>
              User stories
            </CardTitle>
            <CardAction>
              <FlowSectionHelp topic='userStories' />
            </CardAction>
          </CardHeader>
          <CardContent className='flow-page__card-content'>
            <StatValue
              value={report?.userStoriesNotCovered}
              tickets={report?.userStoryTickets ?? []}
              title='User stories'
              context='Not covered by flow metrics'
              onShow={showTickets}
              loading={loading}
            />
            <p className='flow-page__stat-note text-xs text-muted-foreground'>
              Not in flow metrics
            </p>
          </CardContent>
        </Card>
      </section>
      {loading ? (
        <>
          <section className='flow-page__segments grid gap-4 lg:grid-cols-2'>
            <SectionSkeleton body='bars' label='Loading tickets by stage' />
            <SectionSkeleton body='bars' label='Loading tickets by assignee' />
          </section>
          <SectionSkeleton body='rows' rows={6} label='Loading aging' />
          <SectionSkeleton body='chart' label='Loading flow balance' />
          <SectionSkeleton body='chart' label='Loading cycle time' />
          <SectionSkeleton body='panels' label='Loading time in status' />
          <SectionSkeleton body='rows' label='Loading time in pending' />
        </>
      ) : (
      <>
      <section className='flow-page__segments grid gap-4 lg:grid-cols-2'>
        <FlowSegmentCard
          title='By current stage'
          description='Unfinished Task/Bug/Feedback by workflow stage. Select a stage to see its tickets.'
          variant='stage'
          segments={report?.byStage ?? []}
          onSelect={selectSegment('By current stage')}
          onShowTickets={showTickets}
        />
        <FlowSegmentCard
          title='By current assignee'
          description='Unfinished Task/Bug/Feedback by who holds it now. Select a person to see their tickets.'
          variant='assignee'
          segments={report?.byAssignee ?? []}
          onSelect={selectSegment('By current assignee')}
          onShowTickets={showTickets}
        />
      </section>
      <FlowAgingCard rows={report?.aging ?? []} asOf={report?.asOf} />
      <FlowBalanceCard
        onShowTickets={showTickets}
        weeks={report?.weekly ?? []}
        onSelect={(bucket, kind) =>
          setSelection({
            memberName: `Week of ${bucket.label}`,
            columnLabel: FLOW_SERIES[kind].label,
            tickets: bucket.tickets[kind],
            eventLabel: FLOW_SERIES[kind].eventLabel,
          })
        }
      />
      {/* <Card className='flow-page__net-movement-card'>
        <CardHeader className='flow-page__card-header'>
          <CardTitle className='flow-page__card-title text-sm'>
            Net backlog movement
          </CardTitle>
          <CardAction>
            <FlowSectionHelp topic='netMovement' />
          </CardAction>
        </CardHeader>
        <CardContent className='flow-page__card-content'>
          <p className='flow-page__card-note mb-3 text-xs text-muted-foreground'>
            Unfinished CFD bands: Backlog + Pending + In Progress + QC +
            unknown. Selected range net:{' '}
            {report?.netMovementRange.netMovement ?? '—'} (
            {report?.netMovementRange.unfinishedStart ?? '—'} →{' '}
            {report?.netMovementRange.unfinishedEnd ?? '—'}).
          </p>
          <div className='flow-page__table-wrapper overflow-auto'>
            <table className='flow-page__table flow-page__net-movement-table w-full text-left text-sm'>
              <thead>
                <tr>
                  <th>Week</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Net</th>
                  <th>Reconciliation</th>
                  <th>Difference</th>
                </tr>
              </thead>
              <tbody>
                {(report?.netMovement ?? []).map((point) => (
                  <tr key={point.date} className='flow-page__row'>
                    <td>{point.label}</td>
                    <td>{point.unfinishedStart}</td>
                    <td>{point.unfinishedEnd}</td>
                    <td>{point.netMovement}</td>
                    <td>{point.reconciliation}</td>
                    <td>
                      {point.reconciliationDifference}
                      {point.dataQualityWarning ? (
                        <span
                          className='flow-page__warning-icon ml-2 text-amber-600'
                          title={point.dataQualityWarning}
                        >
                          ⚠
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div
            className='flow-page__trend-chart mt-4 h-24'
            aria-label='Net backlog movement trend chart'
          >
            <svg
              viewBox='0 0 600 100'
              className='flow-page__trend-svg h-full w-full'
              role='img'
            >
              <polyline
                fill='none'
                stroke='currentColor'
                strokeWidth='2'
                points={(report?.netMovement ?? [])
                  .map(
                    (point, index, all) =>
                      `${all.length <= 1 ? 300 : (index * 580) / (all.length - 1) + 10},${50 - Math.max(-45, Math.min(45, point.netMovement * 8))}`,
                  )
                  .join(' ')}
              />
            </svg>
          </div>
        </CardContent>
      </Card> */}
      <section
        className='flow-page__cycle-time'
        aria-label='Cycle time distribution'
      >
        <CycleTimeChart
          title='Task, Bug & Feedback cycle time'
          data={report?.cycleTime ?? []}
          metric='cycle'
          excludedCount={report?.cycleTimeExcludedCount ?? 0}
          coverage={coverage}
        />
      </section>
      <FlowTimeInStatusCard
        rows={report?.timeInStatus ?? []}
        onShowTickets={showTickets}
      />
      <FlowPendingCard
        summary={report?.pendingSummary ?? []}
        durations={report?.pendingDurations ?? []}
        onShowTickets={showTickets}
      />
      </>
      )}
      <MemberTicketsDialog
        selection={selection}
        onClose={() => setSelection(null)}
        description='Tickets behind the selected number or bar. Select a ticket number or subject to open it in OpenProject.'
      />
    </div>
  );
}
