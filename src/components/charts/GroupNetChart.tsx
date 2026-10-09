import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatSessionDate, useTranslation } from '../../i18n';
import type { Locale } from '../../engine/context';
import type { CumulativePoint } from '../../engine/stockView';
import { tickLabel, xTickLabels, yAxisTicks } from './axisTicks';

interface GroupNetChartProps {
  points: CumulativePoint[];
  locale: Locale;
}

export function GroupNetChart({ points, locale }: GroupNetChartProps) {
  const { t } = useTranslation();
  const intl = new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 });
  const data = points.map((point) => ({
    date: point.date,
    label: formatSessionDate(point.date, locale),
    app: point.appFacing,
    institution: point.institutionFacing,
    other: point.otherMixed,
    unknown: point.unknown,
  }));
  const seriesValues = data.flatMap((point) =>
    [point.app, point.institution, point.other, point.unknown].filter((value): value is number => value !== null),
  );
  const pad = seriesValues.length > 1 ? Math.max((Math.max(...seriesValues) - Math.min(...seriesValues)) * 0.05, 500) : 500;
  const yMin = seriesValues.length > 0 ? Math.min(...seriesValues) - pad : -500;
  const yMax = seriesValues.length > 0 ? Math.max(...seriesValues) + pad : 500;
  const yTicks = yAxisTicks(yMin, yMax);
  const xTicks = xTickLabels(data.map((point) => point.label));

  return (
    <div
      role="img"
      aria-label={t('stock.groupNetChartAria', { count: String(points.length) })}
      className="h-64 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 48, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#1E293B" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} ticks={xTicks} interval={0} />
          <YAxis
            domain={[yMin, yMax]}
            ticks={yTicks}
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            tickLine={false}
            tickFormatter={tickLabel}
            width={52}
          />
          <Tooltip
            contentStyle={{ background: '#121A2B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
            labelStyle={{ color: '#E6EAF2', fontSize: 12 }}
            itemStyle={{ fontSize: 12 }}
            formatter={(value: unknown, name: string) => [
              typeof value === 'number' ? intl.format(value) : '—',
              legendLabel(name),
            ]}
          />
          <Legend formatter={(name: string) => legendLabel(name)} wrapperStyle={{ fontSize: 12 }} />
          <Line type="linear" dataKey="app" stroke="#14B8A6" strokeWidth={2} dot={false} connectNulls={false} />
          <Line type="linear" dataKey="institution" stroke="#F58220" strokeWidth={2} dot={false} connectNulls={false} />
          <Line type="linear" dataKey="other" stroke="#94A3B8" strokeWidth={1.5} dot={false} connectNulls={false} />
          <Area
            type="linear"
            dataKey="unknown"
            stroke="#64748B"
            fill="#64748B"
            fillOpacity={0.12}
            strokeWidth={1.5}
            strokeDasharray="4 3"
            dot={false}
            connectNulls={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );

  function legendLabel(name: string): string {
    switch (name) {
      case 'app':
        return t('stock.groupApp');
      case 'institution':
        return t('stock.groupInstitution');
      case 'other':
        return t('stock.groupOther');
      default:
        return t('stock.groupUnknown');
    }
  }
}
