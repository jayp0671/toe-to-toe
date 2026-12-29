// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ChallengeDetail } from './challenge-detail.tsx';
import { ChallengeList } from './challenge-list.tsx';
import { CreateFlow } from './create-flow.tsx';
import type { Challenge } from './model.ts';

const entry = (userId: string, status: 'invited' | 'accepted', rank: number | null = null) => ({
  userId,
  status,
  points: 0,
  steps: 0,
  crowns: 0,
  rank,
});
const race: Challenge = {
  id: 'r1',
  type: 'race',
  startDate: '2027-01-10',
  endDate: '2027-01-12',
  status: 'active',
  winner: null,
  entries: [entry('me', 'invited'), entry('sam', 'accepted', 1)],
};
const member = (id: string, name: string) => ({
  id,
  name,
  color: 0,
  avatar_url: null,
  commissioner: false,
  last_sync_at: null,
  steps: 0,
  record: null,
});
const members = [member('me', 'Jay'), member('sam', 'Sam')];

describe('Challenges (§7.2)', () => {
  it('lists mine by tab with days left', () => {
    render(
      <MemoryRouter>
        <ChallengeList challenges={[race]} userId="me" today="2027-01-11" onStart={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('1 player · 2 days left')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Upcoming'));
    expect(screen.getByText('No challenges yet. Start a 3-day Race?')).toBeTruthy();
  });

  it('lets an invitee join until the start date ends', () => {
    const onRespond = vi.fn();
    const show = (today: string) =>
      render(
        <ChallengeDetail
          challenge={race}
          members={members}
          days={[]}
          userId="me"
          today={today}
          onRespond={onRespond}
        />,
      );
    show('2027-01-10').unmount();
    show('2027-01-10');
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(onRespond).toHaveBeenCalledWith(true);
  });

  it('walks type, players, duration, scoring and review', () => {
    const onCreate = vi.fn(() => Promise.resolve());
    render(
      <CreateFlow
        crewId="c1"
        members={members}
        userId="me"
        today="2027-01-09"
        onCreate={onCreate}
      />,
    );
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    next();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('checkbox'));
    next();
    next();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Send invites' }));
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'race',
        invitees: ['sam'],
        start_date: '2027-01-10',
        days: 3,
      }),
    );
  });
});
