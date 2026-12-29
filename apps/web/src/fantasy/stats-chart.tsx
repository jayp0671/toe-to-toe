import { formatPoints } from '@t2t/engine';
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { StatDay } from './stats.ts';

const tooltip = { background: 'var(--surface-2)', border: 'none' };

/** Daily score line or steps-per-day bars. The text above each carries the summary for VoiceOver. */
export default function StatsChart({
  days,
  kind,
}: {
  days: readonly StatDay[];
  kind: 'points' | 'steps';
}) {
  const rows = days.map((d) => ({ ...d, day: Number(d.date.slice(8)) }));
  const show = (v: number) => (kind === 'points' ? formatPoints(v) : v.toLocaleString('en-US'));
  const axes = (
    <>
      <XAxis dataKey="day" stroke="var(--text-2)" fontSize={11} />
      <YAxis
        stroke="var(--text-2)"
        fontSize={11}
        width={48}
        tickFormatter={(v: number) =>
          kind === 'points' ? String(Math.round(v / 100)) : `${Math.round(v / 1000)}k`
        }
      />
      <Tooltip formatter={(v) => show(Number(v))} contentStyle={tooltip} />
    </>
  );
  return (
    <div
      role="img"
      aria-label={kind === 'points' ? 'Daily score line' : 'Steps per day bars'}
      className="h-40"
    >
      <ResponsiveContainer width="100%" height="100%">
        {kind === 'points' ? (
          <LineChart data={rows}>
            {axes}
            <Line dataKey="points" stroke="var(--you)" strokeWidth={2} isAnimationActive={false} />
          </LineChart>
        ) : (
          <BarChart data={rows}>
            {axes}
            <Bar dataKey="steps" fill="var(--you)" isAnimationActive={false} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
