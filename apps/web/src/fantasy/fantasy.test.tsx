// @vitest-environment jsdom
import { DEFAULT_SCORING_CONFIG } from '@t2t/engine';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { FantasyData, Game } from './fantasy-data.ts';
import { BracketTab } from './bracket-tab.tsx';
import { MatchupTab } from './matchup-tab.tsx';
import { ScheduleTab } from './schedule-tab.tsx';
import { StandingsTab } from './standings-tab.tsx';

const NOW = '2027-01-10T20:00:00Z';
const player = (id: string, name: string) => ({
  id,
  name,
  tz: 'America/New_York',
  avatarUrl: null,
  color: 0,
  former: false,
});
const game = (date: string, over: Partial<Game> = {}): Game => ({
  id: date,
  date,
  a: 'me',
  b: 'priya',
  scoreA: null,
  scoreB: null,
  status: 'live',
  winner: null,
  isForfeit: false,
  ...over,
});
const day = (playerId: string, steps: number) => ({
  playerId,
  date: '2027-01-10',
  steps,
  flights: 0,
  hours: [{ hourStartUtc: '2027-01-10T15:00:00Z', steps }],
});
const row = (playerId: string, rank: number) => ({
  playerId,
  rank,
  h2h: '1-0-0',
  crew: '1-0-0',
  winPct: 1000,
  pointsFor: 10500,
  pointsAgainst: 9000,
  streak: 'W1',
});
const data: FantasyData = {
  season: {
    id: 's',
    month: '2027-01-01',
    status: 'live',
    bracketSize: 2,
    config: DEFAULT_SCORING_CONFIG,
    crewGameOn: true,
  },
  signup: null,
  players: [player('me', 'Jay'), player('priya', 'Priya')],
  games: [
    game('2027-01-09', { status: 'final', scoreA: 10500, scoreB: 9000, winner: 'me' }),
    game('2027-01-10'),
  ],
  byes: [{ date: '2027-01-11', playerId: 'me' }],
  standings: [row('priya', 2), row('me', 1)],
  days: [day('me', 8432), day('priya', 7910)],
  modifiers: {},
  syncedAt: {},
};
const show = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Fantasy tab', () => {
  it('reads today’s live game, the Crew Game rank and past results', () => {
    show(<MatchupTab data={data} userId="me" now={NOW} />);
    expect(
      screen.getByRole('link', {
        name: 'Live. You 84.32, Priya 79.10. You lead by 5.22.',
      }),
    ).toBeTruthy();
    expect(screen.getByText('1st of 2, winning')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Results' }).textContent).toContain('W');
    expect(screen.getByText('Final')).toBeTruthy();
  });

  it('says how many steps take the lead when behind', () => {
    show(<MatchupTab data={data} userId="priya" now={NOW} />);
    expect(screen.getByText('523 steps to take the lead')).toBeTruthy();
  });

  it('lists the month with opponents, byes, rest and playoff days', () => {
    show(<ScheduleTab data={data} userId="me" now={NOW} />);
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toHaveLength(31);
    expect(items[8]).toContain('You won');
    expect(items[9]).toContain('vs Priya');
    expect(items[10]).toContain('Bye');
    expect(items[11]).toContain('Rest');
    expect(items[30]).toContain('Playoffs');
  });

  it('orders standings by rank and opens a player’s season', () => {
    show(<StandingsTab data={data} userId="me" />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]?.textContent).toContain('Jay');
    expect(rows[1]?.textContent).toContain('105.00');
    fireEvent.click(screen.getByRole('button', { name: 'Priya' }));
    expect(screen.getByRole('dialog').textContent).toContain('90.00');
  });
});

describe('Bracket', () => {
  it('is labelled as projected before seeding', () => {
    show(<BracketTab data={data} userId="me" now={NOW} />);
    expect(screen.getByText(/Projected bracket/)).toBeTruthy();
    expect(screen.getByText('Priya')).toBeTruthy();
  });

  it('shows series dots, today’s game and the champion', () => {
    const series = [
      {
        id: 'f',
        round: 2,
        a: { seed: 1, playerId: 'me' },
        b: { seed: 2, playerId: 'priya' },
        winsA: 1,
        winsB: 0,
        winner: null,
      },
    ];
    const live = { ...data, series, games: [game('2027-01-10', { seriesId: 'f' })] };
    const { rerender } = show(<BracketTab data={live} userId="me" now={NOW} />);
    expect(screen.queryByText(/Projected/)).toBeNull();
    expect(screen.getByRole('img', { name: '1 win' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Today’s game' })).toBeTruthy();
    expect(screen.queryByTestId('confetti')).toBeNull();

    rerender(
      <MemoryRouter>
        <BracketTab
          data={{
            ...live,
            season: { ...(data.season as NonNullable<FantasyData['season']>), championId: 'me' },
          }}
          userId="me"
          now={NOW}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Champion')).toBeTruthy();
    expect(screen.getByTestId('confetti')).toBeTruthy();
  });
});
