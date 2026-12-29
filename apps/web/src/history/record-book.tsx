import { Card } from '../components/card.tsx';
import type { CrewHistory } from './history-data.ts';
import { BADGES, dayLabel, RECORDS, recordValue } from './labels.ts';

export function RecordBook({ history }: { history: CrewHistory }) {
  const order = Object.keys(RECORDS);
  const records = [...history.records].sort(
    (x, y) => order.indexOf(x.record ?? '') - order.indexOf(y.record ?? ''),
  );
  return (
    <>
      <Card title="Record book">
        {records.length === 0 && <p className="text-text-2">No records yet.</p>}
        <ul aria-label="Records" className="flex flex-col gap-2">
          {records.map((r) => (
            <li key={r.record} className="flex justify-between gap-3">
              <span>
                <span className="block">{RECORDS[r.record ?? ''] ?? r.record}</span>
                <span className="text-footnote text-text-2">
                  {history.name(r.user_id)}
                  {r.opponent_id && ` vs ${history.name(r.opponent_id)}`} · {dayLabel(r.date ?? '')}
                </span>
              </span>
              <span className="font-semibold">{recordValue(r.record ?? '', r.value ?? 0)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Trophy room">
        {history.trophies.length === 0 && <p className="text-text-2">No trophies yet.</p>}
        <ul aria-label="Trophy room" className="flex flex-col gap-2">
          {[...history.trophies].reverse().map((t) => (
            <li
              key={`${t.badge}-${t.season_id}-${t.user_id}`}
              className="flex justify-between gap-3"
            >
              <span>
                <span className="block">{history.name(t.user_id)}</span>
                <span className="text-footnote text-text-2">
                  {BADGES[t.badge ?? ''] ?? t.badge}
                </span>
              </span>
              <span className="text-footnote text-text-2">{dayLabel(t.date ?? '')}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
