import { Bar, BarChart, ReferenceArea, ResponsiveContainer, XAxis, YAxis } from 'recharts';

export interface HourRow {
  hour: number;
  you: number;
  them: number;
}

const WINDOWS: Record<string, [number, number]> = { early_bird: [0, 8], final_push: [20, 23] };

/** Hourly steps side by side, each in its own local hour, with a modifier window shaded. */
export function HourBars({
  rows,
  modifier,
  summary,
}: {
  rows: HourRow[];
  modifier: string | undefined;
  summary: string;
}) {
  const shade = modifier ? WINDOWS[modifier] : undefined;
  return (
    <figure>
      <div aria-hidden className="h-40">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ left: 0, right: 0, top: 4, bottom: 0 }}>
            {shade && (
              <ReferenceArea
                x1={shade[0]}
                x2={shade[1]}
                fill="var(--color-modifier)"
                fillOpacity={0.15}
              />
            )}
            <XAxis
              dataKey="hour"
              ticks={[0, 6, 12, 18, 23]}
              tick={{ fill: 'currentColor', fontSize: 12 }}
            />
            <YAxis hide />
            <Bar dataKey="you" fill="var(--color-you)" isAnimationActive={false} />
            <Bar dataKey="them" fill="var(--color-opponent)" isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-footnote text-text-2">{summary}</figcaption>
    </figure>
  );
}
