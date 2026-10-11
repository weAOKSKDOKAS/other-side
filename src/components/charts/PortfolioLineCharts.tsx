// The two Recharts line charts of the portfolio analytics layer, in their own
// module so the lazy/sync split in PortfolioAnalyticsCard keeps Recharts out of
// the main browser bundle. Every number shown here comes from
// engine/portfolio.ts arithmetic; the tooltips and tick labels only format it.

import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Locale } from '../../engine/context';
import type { PortfolioAnalytics, PriceSeries } from '../../engine/portfolio';
import { formatSessionDate, intlLocale, useTranslation } from '../../i18n';
import { xTickLabels, yAxisTicks } from './axisTicks';
import { idrCompact, signedPercent } from '../PortfolioCharts';

interface ValueChartProps {
  analytics: PortfolioAnalytics;
  locale: Locale;
  compact?: boolean;
}

// The modelled portfolio value V(t) over every common close in the loaded
// window. One line, IDR axis, no benchmark: the benchmark lives on the
// performance chart where both series share a percentage baseline.
export function PortfolioValueChart({ analytics, locale, compact = false }: ValueChartProps) {
  const { t } = useTranslation();
  const intl = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 0 });
  const data = analytics.valueSeries.map((point) => ({
    date: point.date,
    label: formatSessionDate(point.date, locale),
    value: point.value,
  }));
  const values = data.map((point) => point.value);
  const pad = values.length > 1 ? Math.max((Math.max(...values) - Math.min(...values)) * 0.05, 1) : 1;
  const yMin = Math.min(...values) - pad;
  const yMax = Math.max(...values) + pad;
  const yTicks = yAxisTicks(yMin, yMax);
  const xTicks = xTickLabels(data.map((point) => point.label));

  return (
    <div
      role="img"
      aria-label={t('analytics.chart.valueAria', { count: String(data.length) })}
      className={compact ? 'h-40 w-full' : 'h-56 w-full'}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 24, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#E3E8F0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#5A6B84', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: '#E3E8F0' }}
            ticks={xTicks}
            interval={0}
          />
          <YAxis
            domain={[yMin, yMax]}
            ticks={yTicks}
            tick={{ fill: '#5A6B84', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => idrCompact(value, locale)}
            width={64}
          />
          <Tooltip
            contentStyle={{
              background: '#FFFFFF',
              border: '1px solid #E3E8F0',
              borderRadius: 8,
              boxShadow: '0 8px 24px -16px rgba(11, 18, 32, 0.35)',
            }}
            labelStyle={{ color: '#0B1220', fontSize: 12, fontWeight: 600 }}
            itemStyle={{ fontSize: 12 }}
            formatter={(value: unknown, name: string) => [
              typeof value === 'number' ? `Rp${intl.format(value)}` : '\u2014',
              name === 'value' ? t('analytics.chart.valueName') : name,
            ]}
          />
          <Line type="linear" dataKey="value" stroke="#0B1220" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

interface PerformanceChartProps {
  analytics: PortfolioAnalytics;
  benchmarkSeries: PriceSeries | null;
  locale: Locale;
}

// Portfolio and benchmark percentage change on one shared baseline: the window
// start of the same N+1 common closes the return facts are computed from, so
// the line ends equal the stated percentages.
export function PortfolioPerformanceChart({ analytics, benchmarkSeries, locale }: PerformanceChartProps) {
  const { t } = useTranslation();
  const windowSet = new Set(
    analytics.valueSeries.slice(Math.max(analytics.valueSeries.length - (analytics.sessions + 1), 0)).map((p) => p.date),
  );
  const valueByDate = new Map(analytics.valueSeries.map((point) => [point.date, point.value]));
  const benchmarkByDate = new Map<string, number>();
  if (benchmarkSeries !== null && analytics.benchmark !== null) {
    for (const bar of benchmarkSeries.bars) {
      if (bar.close !== null) benchmarkByDate.set(bar.date, bar.close);
    }
  }
  const windowDates = [...windowSet].sort();
  const baselineValue = valueByDate.get(windowDates[0] ?? '') ?? null;
  const baselineBenchmark =
    analytics.benchmark !== null && benchmarkByDate.size > 0
      ? benchmarkByDate.get(windowDates[0] ?? '') ?? null
      : null;

  const data = windowDates.map((date) => ({
    date,
    label: formatSessionDate(date, locale),
    portfolio:
      baselineValue !== null && baselineValue !== 0 && valueByDate.has(date)
        ? Math.round(((valueByDate.get(date)! / baselineValue - 1) * 1000) / 10) / 100
        : null,
    benchmark:
      baselineBenchmark !== null && baselineBenchmark !== 0 && benchmarkByDate.has(date)
        ? Math.round(((benchmarkByDate.get(date)! / baselineBenchmark - 1) * 1000) / 10) / 100
        : null,
  }));

  const seriesValues = data
    .flatMap((point) => [point.portfolio, point.benchmark])
    .filter((value): value is number => value !== null);
  const pad = seriesValues.length > 1 ? Math.max((Math.max(...seriesValues) - Math.min(...seriesValues)) * 0.1, 0.5) : 0.5;
  const yMin = (seriesValues.length > 0 ? Math.min(...seriesValues) : -1) - pad;
  const yMax = (seriesValues.length > 0 ? Math.max(...seriesValues) : 1) + pad;
  const yTicks = yAxisTicks(yMin, yMax);
  const xTicks = xTickLabels(data.map((point) => point.label));

  return (
    <div role="img" aria-label={t('analytics.chart.performanceAria')} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 24, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#E3E8F0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#5A6B84', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: '#E3E8F0' }}
            ticks={xTicks}
            interval={0}
          />
          <YAxis
            domain={[yMin, yMax]}
            ticks={yTicks}
            tick={{ fill: '#5A6B84', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => signedPercent(value / 100, locale)}
            width={56}
          />
          <Tooltip
            contentStyle={{
              background: '#FFFFFF',
              border: '1px solid #E3E8F0',
              borderRadius: 8,
              boxShadow: '0 8px 24px -16px rgba(11, 18, 32, 0.35)',
            }}
            labelStyle={{ color: '#0B1220', fontSize: 12, fontWeight: 600 }}
            itemStyle={{ fontSize: 12 }}
            formatter={(value: unknown, name: string) => [
              typeof value === 'number' ? signedPercent(value / 100, locale) : '\u2014',
              name === 'portfolio'
                ? t('analytics.chart.portfolioName')
                : t('analytics.chart.benchmarkName', { symbol: analytics.benchmark?.symbol ?? '' }),
            ]}
          />
          <Legend
            formatter={(name: string) =>
              name === 'portfolio'
                ? t('analytics.chart.portfolioName')
                : t('analytics.chart.benchmarkName', { symbol: analytics.benchmark?.symbol ?? '' })
            }
            wrapperStyle={{ fontSize: 12, color: '#0B1220', paddingTop: 4 }}
          />
          <Line type="linear" dataKey="portfolio" stroke="#0B1220" strokeWidth={2} dot={false} connectNulls={false} />
          {analytics.benchmark !== null ? (
            <Line
              type="linear"
              dataKey="benchmark"
              stroke="#64748B"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              connectNulls={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
