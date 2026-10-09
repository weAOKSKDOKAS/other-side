import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatSessionDate, useTranslation } from '../../i18n';
import type { Locale } from '../../engine/context';
import type { ProxyPoint } from '../../engine/stockView';
import { tickLabel, xTickLabels, yAxisTicks } from './axisTicks';

interface ProxyChartProps {
  points: ProxyPoint[];
  selectedSessionDate: string;
  locale: Locale;
}

export function ProxyChart({ points, selectedSessionDate, locale }: ProxyChartProps) {
  const { t } = useTranslation();
  const intl = new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-GB', { maximumFractionDigits: 0 });
  const data = points.map((point) => ({
    date: point.date,
    label: formatSessionDate(point.date, locale),
    proxy: point.display,
  }));
  const selected = data.find((point) => point.date === selectedSessionDate);
  const capturedCount = points.filter((point) => point.display !== null).length;
  const capturedValues = data.flatMap((point) => (point.proxy !== null ? [point.proxy] : []));
  const yMin = capturedValues.length > 0 ? Math.min(...capturedValues) - 200 : 0;
  const yMax = capturedValues.length > 0 ? Math.max(...capturedValues) + 200 : 1;
  const yTicks = capturedValues.length > 0 ? yAxisTicks(yMin, yMax) : [];
  const xTicks = xTickLabels(data.map((point) => point.label));

  return (
    <div
      role="img"
      aria-label={t('stock.proxyChartAria', { count: String(capturedCount) })}
      className="h-48 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 48, bottom: 0, left: 8 }}>
          <CartesianGrid stroke="#1E293B" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} ticks={xTicks} interval={0} />
          <YAxis
            domain={[yMin, yMax]}
            ticks={yTicks}
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            tickLine={false}
            tickFormatter={tickLabel}
            width={40}
          />
          <Tooltip
            contentStyle={{ background: '#121A2B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8 }}
            labelStyle={{ color: '#E6EAF2', fontSize: 12 }}
            itemStyle={{ color: '#E6EAF2', fontSize: 12 }}
            formatter={(value: unknown) => (typeof value === 'number' ? `Rp${intl.format(value)}` : '—')}
          />
          <Line type="linear" dataKey="proxy" stroke="#E6EAF2" strokeWidth={2} dot={false} />
          {selected && selected.proxy !== null ? (
            <ReferenceDot x={selected.label} y={selected.proxy} r={4} fill="#F58220" stroke="none" />
          ) : null}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
