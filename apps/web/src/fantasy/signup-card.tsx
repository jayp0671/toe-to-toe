import { DateTime } from 'luxon';
import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { zoneLabel } from '../lib/zones.ts';
import type { FantasyData } from './fantasy-data.ts';

interface Props {
  signup: FantasyData['signups'][number];
  homeTz: string;
  onJoin: () => Promise<unknown>;
  onLeave: () => Promise<unknown>;
}

/** Join or leave next month's season while sign-ups are open (docs/PLAN.md §5.1). */
export function SignupCard({ signup, homeTz, onJoin, onLeave }: Props) {
  const [error, setError] = useState('');
  const month = DateTime.fromISO(signup.month).toFormat('LLLL', { locale: 'en-US' });
  const run = (action: () => Promise<unknown>) => {
    setError('');
    action().catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not save.'));
  };
  return (
    <Card caption="Sign-ups open" title={`${month} season`}>
      <p className="text-text-2 mb-2">
        {signup.startDate !== signup.month &&
          `Short first season: starts ${DateTime.fromISO(signup.startDate).toFormat('LLL d', { locale: 'en-US' })}, sign-ups lock at 8 PM the night before. `}
        {signup.players} signed up.{' '}
        {signup.joined ? 'You are in.' : `Your home zone will be ${zoneLabel(homeTz)}.`}
      </p>
      <Button onClick={() => run(signup.joined ? onLeave : onJoin)}>
        {signup.joined ? 'Withdraw' : `Join ${month}`}
      </Button>
      {error && (
        <p role="alert" className="text-loss mt-2">
          {error}
        </p>
      )}
    </Card>
  );
}
