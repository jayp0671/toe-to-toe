// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminView } from './admin-screen.tsx';

describe('admin page', () => {
  it('shows failed invariants, sync and health, with the staging banner', () => {
    render(
      <AdminView
        staging
        data={{
          players: [
            { id: 'a', name: 'Jay', last_sync_at: null, today_steps: 12, sources: ['iPhone'] },
          ],
          cron: [{ job: 'jobs-tick', status: 'failed', started_at: null, message: 'boom' }],
          invariants: [
            { run_date: '2027-01-02', ok: false, seasons_checked: 1, problems: ['bad game'] },
          ],
          open_reviews: 0,
          push_failures: null,
          db_size_bytes: 10_485_760,
        }}
      />,
    );
    expect(screen.getByText('STAGING')).toBeTruthy();
    expect(screen.getByText('2027-01-02: 1 failed')).toBeTruthy();
    expect(screen.getByText('bad game')).toBeTruthy();
    expect(screen.getByText('10 of 500 MB')).toBeTruthy();
    expect(screen.getByText('boom')).toBeTruthy();
  });
});
