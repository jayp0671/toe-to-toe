import { localDateOf, systemClock } from '@t2t/engine';
import { Link } from 'react-router';
import { ChallengeCard } from '../challenges/challenge-card.tsx';
import { useChallenges } from '../challenges/challenges-data.ts';
import { mine, tabOf } from '../challenges/model.ts';
import { Card } from '../components/card.tsx';
import { useJourney } from '../journey/journey-data.ts';
import { ProgressSummary } from '../journey/journey-panel.tsx';
import type { Client } from '../lib/supabase.ts';

const link = 'text-accent-text flex min-h-11 items-center font-semibold';

/** Home's active challenges and Journey strip (Appendix B7). */
export function HomeExtras({ client, userId, tz }: { client: Client; userId: string; tz: string }) {
  const challenges = useChallenges(client, userId);
  const journey = useJourney(client, userId).data?.journey;
  const today = localDateOf(systemClock.now(), tz);
  const active = mine(challenges.data?.challenges ?? [], userId).filter(
    (c) =>
      tabOf(c, today) === 'Active' ||
      c.entries.some((e) => e.userId === userId && e.status === 'invited' && today <= c.startDate),
  );
  return (
    <>
      <Card title="Challenges">
        {active.length > 0 ? (
          <div className="flex snap-x gap-3 overflow-x-auto">
            {active.map((c) => (
              <div key={c.id} className="min-w-[80%] snap-start">
                <ChallengeCard challenge={c} userId={userId} today={today} />
              </div>
            ))}
          </div>
        ) : (
          <Link to="/challenges" className={link}>
            Start a challenge
          </Link>
        )}
      </Card>
      <Card title="Journey">
        {journey && <ProgressSummary journey={journey} />}
        <Link to="/journey" className={link}>
          {journey ? journey.route.name : 'See the Journey'}
        </Link>
      </Card>
    </>
  );
}
