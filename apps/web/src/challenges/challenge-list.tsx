import { useState } from 'react';
import { EmptyState } from '../components/empty-state.tsx';
import { SegmentedControl } from '../components/segmented-control.tsx';
import { ChallengeCard } from './challenge-card.tsx';
import { mine, tabOf, TABS, type Challenge, type Tab } from './model.ts';

export function ChallengeList({
  challenges,
  userId,
  today,
  onStart,
}: {
  challenges: readonly Challenge[];
  userId: string;
  today: string;
  onStart: () => void;
}) {
  const [tab, setTab] = useState<Tab>('Active');
  const shown = mine(challenges, userId).filter((c) => tabOf(c, today) === tab);
  return (
    <>
      <SegmentedControl label="Which challenges" options={TABS} value={tab} onChange={setTab} />
      {shown.length === 0 ? (
        tab === 'Completed' ? (
          <EmptyState message="No finished challenges yet." />
        ) : (
          <EmptyState
            message="No challenges yet. Start a 3-day Race?"
            actionLabel="Start a challenge"
            onAction={onStart}
          />
        )
      ) : (
        shown.map((c) => <ChallengeCard key={c.id} challenge={c} userId={userId} today={today} />)
      )}
    </>
  );
}
