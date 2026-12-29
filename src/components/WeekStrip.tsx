import { Check } from 'lucide-react';
import { getLast7Days } from '../lib/storage';
import type { CheckInEntry } from '../types';

interface WeekStripProps {
  history: CheckInEntry[];
  now: Date;
  /** 'check' shows a tick icon, 'label' shows the word "Fait" / "Jour". */
  variant?: 'check' | 'label';
  compact?: boolean;
}

/** The shared 7-day consistency strip (home panel + history view). */
export function WeekStrip({ history, now, variant = 'check', compact = false }: WeekStripProps) {
  const days = getLast7Days(history, now);

  return (
    <div className={`grid grid-cols-7 gap-1.5 ${compact ? 'mt-4' : 'gap-2 mt-4'}`}>
      {days.map((day) => {
        const done = !!day.entry;
        return (
          <div
            key={day.dateKey}
            className={`flex flex-col items-center justify-center rounded-2xl border ${
              compact ? 'py-2.5' : 'py-3'
            } ${
              done
                ? 'bg-sage-soft border-sage-border text-sage'
                : day.isToday
                  ? 'bg-surface border-ink text-ink'
                  : 'bg-surface-subtle border-transparent text-ink-muted'
            }`}
          >
            <span className="text-[11px] font-medium capitalize">{day.dayShort}</span>
            <span
              className={`font-bold tabular-nums mt-0.5 ${compact ? 'text-sm' : 'text-base'}`}
            >
              {day.dayNum}
            </span>
            <span
              className={`mt-1 flex items-center justify-center font-semibold ${
                compact ? 'h-4 text-[10px]' : 'mt-1.5 text-[11px]'
              }`}
            >
              {done ? (
                variant === 'check' ? (
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : (
                  'Fait'
                )
              ) : day.isToday && variant === 'label' ? (
                'Jour'
              ) : (
                '—'
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
