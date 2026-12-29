import { Crown } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Avatar } from '../components/avatar.tsx';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import type { Member } from '../crew/crew-data.ts';
import { avatarProps } from '../profile/avatar-value.ts';
import type { ChallengeDay } from './challenges-data.ts';
import {
  canAnswer,
  daysLeft,
  KIND_NAMES,
  scoreText,
  shortDate,
  type Challenge,
  type ChallengeEntryView,
} from './model.ts';

// The chart library loads only when there is something to draw.
const DailyChart = lazy(() => import('./daily-chart.tsx'));

export function ChallengeDetail({
  challenge,
  members,
  days,
  userId,
  today,
  onRespond,
}: {
  challenge: Challenge;
  members: readonly Member[];
  days: readonly ChallengeDay[];
  userId: string;
  today: string;
  onRespond: (accept: boolean) => void;
}) {
  const player = (id: string) => {
    const member = members.find((m) => m.id === id);
    return member ?? { id, name: 'Former member', color: 0, avatar_url: null };
  };
  const accepted = challenge.entries
    .filter((e) => e.status === 'accepted')
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const me = challenge.entries.find((e) => e.userId === userId);
  const hill = challenge.type === 'king_of_the_hill';
  const winners =
    challenge.status === 'completed' && accepted.length > 1
      ? accepted.filter((e) => e.rank === 1).map((e) => player(e.userId).name)
      : [];
  const crowned = days.filter((d) => d.crown);

  const line = (e: ChallengeEntryView) => {
    const p = player(e.userId);
    return (
      <li key={e.userId} className="flex min-h-11 items-center gap-3">
        <span className="w-5 text-right">{e.rank ?? '–'}</span>
        <Avatar name={p.name} color={p.color} {...avatarProps(p.avatar_url)} />
        <span className={`flex-1 ${e.userId === userId ? 'text-you font-semibold' : ''}`}>
          {p.name}
          {e.team && <span className="text-footnote text-text-2"> · Team {e.team}</span>}
        </span>
        {challenge.type === 'survival' && (
          <span className="text-footnote text-text-2">
            {e.lives === 0 ? 'Out' : `${e.lives ?? '–'} ${e.lives === 1 ? 'life' : 'lives'}`}
          </span>
        )}
        {hill && (
          <span className="flex items-center gap-1" aria-label={`${e.crowns} crowns`}>
            <Crown aria-hidden size={16} />
            {e.crowns}
          </span>
        )}
        <span className="font-semibold">{scoreText(challenge.type, e.points)}</span>
      </li>
    );
  };

  return (
    <>
      <p className="text-text-2">
        {KIND_NAMES[challenge.type]} · {shortDate(challenge.startDate)} to{' '}
        {shortDate(challenge.endDate)} · {daysLeft(challenge, today)}
      </p>
      {winners.length > 0 && (
        <p className="text-headline text-accent-text">{winners.join(' and ')} won 🏆</p>
      )}
      {me?.status === 'invited' && canAnswer(challenge, today) && (
        <Card title="You're invited">
          <div className="flex flex-col gap-2">
            <Button onClick={() => onRespond(true)}>Join</Button>
            <Button variant="secondary" onClick={() => onRespond(false)}>
              No thanks
            </Button>
          </div>
        </Card>
      )}
      <Card title="Standings">
        <ol>{accepted.map(line)}</ol>
        {challenge.type === 'team_battle' && (
          <p className="mt-2 font-semibold">
            {[1, 2]
              .map((team) => {
                const total = accepted
                  .filter((e) => e.team === team)
                  .reduce((sum, e) => sum + e.points, 0);
                return `Team ${team}: ${scoreText(challenge.type, total)}`;
              })
              .join(' · ')}
          </p>
        )}
        <p className="text-footnote text-text-2 mt-2">Days count once they lock at noon.</p>
      </Card>
      {days.length > 0 && (
        <Card title="Day by day">
          <Suspense fallback={null}>
            <DailyChart days={days} players={accepted.map((e) => player(e.userId))} />
          </Suspense>
        </Card>
      )}
      {hill && crowned.length > 0 && (
        <Card title="Crowns">
          <ul>
            {[...new Set(crowned.map((d) => d.date))].map((date) => (
              <li key={date} className="flex min-h-11 items-center justify-between">
                <span>{shortDate(date)}</span>
                <span>
                  {crowned
                    .filter((d) => d.date === date)
                    .map((d) => player(d.userId).name)
                    .join(' and ')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
