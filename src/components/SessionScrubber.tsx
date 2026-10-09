import { useEffect, useRef, useState } from 'react';
import { formatSessionDate, useTranslation } from '../i18n';
import { nextCapturedDate, previousCapturedDate, type SessionTimeline, type TimelineDay } from '../engine/timeline';

const QUICK_STOPS = ['2026-08-24', '2026-09-03', '2026-09-23'] as const;

interface SessionScrubberProps {
  timeline: SessionTimeline;
  selectedDate: string;
  onSelect: (date: string) => void;
}

export function SessionScrubber({ timeline, selectedDate, onSelect }: SessionScrubberProps) {
  const { t, locale } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const [explainedDay, setExplainedDay] = useState<TimelineDay | null>(null);
  const selectedRef = useRef(selectedDate);
  selectedRef.current = selectedDate;

  const capturedDates = timeline.capturedDates;
  const index = capturedDates.indexOf(selectedDate);
  const prevDate = previousCapturedDate(timeline, selectedDate);
  const nextDate = nextCapturedDate(timeline, selectedDate);

  useEffect(() => {
    setExplainedDay(null);
  }, [selectedDate]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const current = selectedRef.current;
      const next = nextCapturedDate(timeline, current);
      if (next === null) {
        setPlaying(false);
      } else {
        onSelect(next);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, timeline, onSelect]);

  const markerText = (day: TimelineDay): string => {
    const label = formatSessionDate(day.date, locale);
    if (day.kind === 'holiday') return t('scrubber.markerHolidayAria', { date: label });
    if (day.kind === 'excluded') return t('scrubber.markerGreyAria', { date: label, status: t('scrubber.markerExcluded'), reason: day.reason });
    if (day.kind === 'missing') return t('scrubber.markerGreyAria', { date: label, status: t('scrubber.markerMissing'), reason: day.reason });
    return t('scrubber.markerCapturedAria', { date: label });
  };

  return (
    <section aria-label={t('scrubber.label')} className="mt-6 rounded-xl bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">{t('scrubber.title')}</h2>
        <p className="text-xs text-muted">
          {t('scrubber.replayRule', { date: formatSessionDate(selectedDate, locale) })}
        </p>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => prevDate && onSelect(prevDate)}
          disabled={prevDate === null}
          aria-label={t('scrubber.prev')}
          className="rounded-lg border border-white/10 px-2.5 py-1.5 text-sm text-ink transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ‹
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(capturedDates.length - 1, 0)}
          value={index >= 0 ? index : 0}
          disabled={capturedDates.length === 0}
          onChange={(event) => {
            const next = capturedDates[Number(event.target.value)];
            if (next) onSelect(next);
          }}
          aria-label={t('scrubber.sliderAria')}
          aria-valuetext={index >= 0 ? formatSessionDate(selectedDate, locale) : undefined}
          className="min-w-0 flex-1 accent-brand"
        />
        <button
          type="button"
          onClick={() => nextDate && onSelect(nextDate)}
          disabled={nextDate === null}
          aria-label={t('scrubber.next')}
          className="rounded-lg border border-white/10 px-2.5 py-1.5 text-sm text-ink transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ›
        </button>
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          disabled={nextDate === null && !playing}
          aria-pressed={playing}
          aria-label={playing ? t('scrubber.stop') : t('scrubber.play')}
          className="rounded-lg border border-white/10 px-2.5 py-1.5 text-sm font-semibold text-brand transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {playing ? t('scrubber.stop') : t('scrubber.play')}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t('scrubber.quickStops')}</span>
        {QUICK_STOPS.map((date) => (
          <button
            key={date}
            type="button"
            onClick={() => onSelect(date)}
            aria-label={t('scrubber.quickStopAria', { date: formatSessionDate(date, locale) })}
            aria-current={date === selectedDate ? 'date' : undefined}
            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
              date === selectedDate
                ? 'border-brand bg-brand/10 font-semibold text-brand'
                : 'border-white/10 text-muted hover:text-ink'
            }`}
          >
            {formatSessionDate(date, locale)}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto pb-1" role="list" aria-label={t('scrubber.stripLabel')}>
        <div className="flex min-w-max items-end gap-[3px]">
          {timeline.days.map((day) => {
            const selected = day.date === selectedDate;
            if (day.kind === 'captured') {
              return (
                <button
                  key={day.date}
                  type="button"
                  role="listitem"
                  onClick={() => onSelect(day.date)}
                  title={markerText(day)}
                  aria-label={markerText(day)}
                  aria-current={selected ? 'date' : undefined}
                  className={`h-6 w-2.5 rounded-sm transition-colors ${
                    selected ? 'bg-brand' : 'bg-ink/40 hover:bg-ink/70'
                  }`}
                />
              );
            }
            if (day.kind === 'holiday') {
              return (
                <span
                  key={day.date}
                  role="listitem"
                  title={markerText(day)}
                  aria-label={markerText(day)}
                  className="flex h-6 w-2.5 flex-col items-center"
                >
                  <span className="mt-auto h-2 w-2 rounded-full border border-white/25" />
                  <span className="mt-0.5 whitespace-nowrap text-[8px] leading-none text-muted">
                    {t('scrubber.markerHolidayShort')}
                  </span>
                </span>
              );
            }
            return (
              <button
                key={day.date}
                type="button"
                role="listitem"
                onClick={() => setExplainedDay(day)}
                title={markerText(day)}
                aria-label={markerText(day)}
                className="h-6 w-2.5 rounded-sm bg-muted/30 outline-dashed outline-1 outline-muted/50 hover:bg-muted/50"
              />
            );
          })}
        </div>
      </div>

      {explainedDay ? (
        <p role="note" className="mt-2 rounded-lg bg-navy/60 px-3 py-2 text-xs leading-relaxed text-muted">
          <span className="font-semibold text-ink">{formatSessionDate(explainedDay.date, locale)}</span>{' '}
          <span className="font-semibold">
            ({explainedDay.kind === 'excluded' ? t('scrubber.markerExcluded') : t('scrubber.markerMissing')})
          </span>{' '}
          <span className="text-ink/80">{explainedDay.reason}.</span>{' '}
          {explainedDay.kind === 'excluded' ? t('scrubber.excludedExplain') : t('scrubber.missingExplain')}
        </p>
      ) : null}
    </section>
  );
}
