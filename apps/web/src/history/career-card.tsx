import { Card } from '../components/card.tsx';
import type { CrewHistory } from './history-data.ts';
import { BADGES, dayLabel, points } from './labels.ts';

export function CareerCard({ history, userId }: { history: CrewHistory; userId: string }) {
  const career = history.careers.find((c) => c.user_id === userId);
  const trophies = history.trophies.filter((t) => t.user_id === userId);
  if (!career) {
    return (
      <Card title="Career">
        <p className="text-text-2">Stats appear after your first season.</p>
      </Card>
    );
  }
  const rows: [string, string | number][] = [
    ['Record', `${career.wins}-${career.losses}-${career.ties}`],
    ['Playoffs', `${career.playoff_wins}-${career.playoff_losses}`],
    ['Championships', career.championships ?? 0],
    ['Points for', points(career.points_for)],
    ['Average game', points(career.average_score)],
    ['Best game', points(career.high_score)],
    ['Worst game', points(career.low_score)],
    ['10K days', career.ten_k_days ?? 0],
    ['Longest win streak', career.longest_win_streak ?? 0],
  ];
  return (
    <>
      <Card title="Career">
        <dl className="grid grid-cols-2 gap-1">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-text-2">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Trophies">
        {trophies.length === 0 ? (
          <p className="text-text-2">None yet.</p>
        ) : (
          <ul aria-label="Trophies" className="flex flex-col gap-1">
            {trophies.map((t) => (
              <li key={`${t.badge}-${t.season_id}`} className="flex justify-between gap-3">
                <span>{BADGES[t.badge ?? ''] ?? t.badge}</span>
                <span className="text-footnote text-text-2">{dayLabel(t.date ?? '')}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
