// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FantasyData } from './fantasy-data.ts';
import { ReviewsView, type Review } from './reviews-tab.tsx';

const player = (id: string, name: string) => ({
  id,
  name,
  tz: 'America/New_York',
  avatarUrl: null,
  color: 0,
  former: false,
});
const data = { players: [player('me', 'Jay'), player('sam', 'Sam')] } as unknown as FantasyData;
const review: Review = {
  id: 'f1',
  userId: 'sam',
  date: '2027-01-12',
  steps: 41_882,
  reasons: ['over_40k'],
  note: '<b>hiked</b>',
  closesAt: '2027-01-14T17:00:00Z',
  outcome: null,
  votes: [],
};

const show = (userId: string, now = '2027-01-13T17:00:00Z') => {
  const onVote = vi.fn(() => Promise.resolve());
  render(
    <ReviewsView
      data={data}
      reviews={[review]}
      userId={userId}
      now={now}
      onVote={onVote}
      onNote={() => Promise.resolve()}
    />,
  );
  return onVote;
};

describe('Reviews (§5.10)', () => {
  it('lets another player vote, and shows the note as text', () => {
    const onVote = show('me');
    expect(screen.getByText('“<b>hiked</b>”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Void' }));
    expect(onVote).toHaveBeenCalledWith('f1', 'void');
  });

  it('gives the flagged player a note box instead of a vote', () => {
    show('sam');
    expect(screen.queryByRole('button', { name: 'Void' })).toBeNull();
    expect(screen.getByLabelText('Explain your day')).toBeTruthy();
  });

  it('offers nothing once closed', () => {
    show('me', '2027-01-14T17:00:00Z');
    expect(screen.queryByRole('button', { name: 'Void' })).toBeNull();
  });
});
