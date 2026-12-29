import { toInstant } from '@t2t/engine';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { HomeView } from './home-view.tsx';

const players = ['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Fi', 'Me'].map((name) => ({
  id: name,
  name,
  tz: 'America/New_York',
  avatar_url: null,
  color: 0,
}));
const days = players.map((p, i) => ({
  user_id: p.id,
  local_date: '2027-01-11',
  steps: 9000 - i * 1000,
}));

const show = (rows = days) =>
  render(
    <MemoryRouter>
      <HomeView
        data={{ players, days: rows, lastSyncedAt: null }}
        userId="Me"
        now={toInstant('2027-01-11T12:00:00-05:00')}
      />
    </MemoryRouter>,
  );

describe('HomeView', () => {
  it('shows today, the top 5 plus your row, and everyone on See all', () => {
    show();
    expect(screen.getByRole('img', { name: '3,000 steps, 30 percent of 10,000' })).toBeTruthy();
    expect(screen.getByText('7,000 to 10K')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByRole('listitem', { name: '7, Me (you), 3,000 steps, 25.00 points' }));
    fireEvent.click(screen.getByRole('button', { name: 'See all' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(7);
  });

  it('has an empty state and a Sync now link to the Shortcut', () => {
    show([]);
    expect(screen.getByText('Nobody has synced yet today. Be first.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sync now' }).getAttribute('href')).toBe(
      'shortcuts://run-shortcut?name=Toe%20to%20Toe%20Sync',
    );
  });
});

describe('HomeView modifiers (§5.4)', () => {
  it('shows a revealed modifier and explains it on tap', () => {
    render(
      <MemoryRouter>
        <HomeView
          data={{
            players,
            days,
            lastSyncedAt: null,
            modifiers: [{ date: '2027-01-12', type: 'early_bird' }],
          }}
          userId="Me"
          now={toInstant('2027-01-11T21:00:00-05:00')}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tomorrow: Early Bird' }));
    expect(screen.getByRole('dialog', { name: 'Early Bird' }).textContent).toContain(
      'steps before 9 AM count 1.5×',
    );
  });
});
