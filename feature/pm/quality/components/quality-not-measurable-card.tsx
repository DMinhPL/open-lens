/**
 * Quality Analytics → "Not measurable yet": quality metrics OpenLens cannot compute, with the
 * OpenProject data each one is missing.
 */
import { Link2Off, MapPinOff, Timer } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { QualitySectionHelp } from './quality-help';

/** Metrics OpenLens cannot compute yet, with what is missing in OpenProject. */
const NOT_MEASURABLE = [
  {
    title: 'Confirmed defect rate',
    reason: 'Bugs are not linked to the ticket that caused them.',
    Icon: Link2Off,
  },
  {
    title: 'Escaped defect rate',
    reason: 'Environment is filled on 0/88 Bugs.',
    Icon: MapPinOff,
  },
  {
    title: 'Rework effort ratio',
    reason: 'Logged hours are not marked as rework.',
    Icon: Timer,
  },
];

export function QualityNotMeasurableCard() {
  return (
    <Card className='quality-not-measurable-card quality-page__unavailable-section border-dashed bg-muted/20 shadow-none'>
      <CardHeader className='quality-not-measurable-card__header gap-1'>
        <div className='flex items-baseline justify-between gap-2'>
          <CardTitle className='quality-not-measurable-card__title text-sm'>
            Not measurable yet
          </CardTitle>
          <QualitySectionHelp topic='notMeasurable' />
        </div>
        <CardDescription className='quality-not-measurable-card__description text-xs'>
          These need data OpenProject does not record today.
        </CardDescription>
      </CardHeader>
      <CardContent className='quality-not-measurable-card__content'>
        <ul className='quality-not-measurable-card__list grid gap-3 sm:grid-cols-3'>
          {NOT_MEASURABLE.map(({ title, reason, Icon }) => (
            <li
              key={title}
              className='quality-not-measurable-card__item flex items-start gap-3'
            >
              <span
                aria-hidden
                className='flex size-8 shrink-0 items-center justify-center rounded-md border bg-card text-muted-foreground'
              >
                <Icon className='size-4' />
              </span>
              <span className='flex min-w-0 flex-col'>
                <span className='text-sm font-medium text-muted-foreground'>
                  {title}
                </span>
                <span className='text-xs text-muted-foreground'>{reason}</span>
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
