import { formatPoints } from '@t2t/engine';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ChallengeDay } from './challenges-data.ts';
import { shortDate } from './model.ts';

/** Each player's daily points. The standings above carry the same numbers for VoiceOver. */
export default function DailyChart({
  days,
  players,
}: {
  days: readonly ChallengeDay[];
  players: readonly { id: string; name: string; color: number }[];
}) {
  const rows = [...new Set(days.map((d) => d.date))].map((date) => ({
    date: shortDate(date),
    ...Object.fromEntries(days.filter((d) => d.date === date).map((d) => [d.userId, d.points])),
  }));
  return (
    <div role="img" aria-label="Points per day for each player" className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis dataKey="date" stroke="var(--text-2)" fontSize={11} />
          <YAxis
            stroke="var(--text-2)"
            fontSize={11}
            width={48}
            tickFormatter={(v: number) => String(Math.round(v / 100))}
          />
          <Tooltip
            formatter={(v) => formatPoints(Number(v))}
            contentStyle={{ background: 'var(--surface-2)', border: 'none' }}
          />
          {players.map((p) => (
            <Line
              key={p.id}
              dataKey={p.id}
              name={p.name}
              stroke={`var(--player-${p.color % 10})`}
              strokeWidth={2}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
