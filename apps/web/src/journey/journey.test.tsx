// @vitest-environment jsdom
import { METERS_PER_MILE, ROUTES } from '@t2t/engine';
import { fireEvent, render, screen } from '@testing-library/react';
import { DateTime } from 'luxon';
import { describe, expect, it, vi } from 'vitest';
import { ProgressSummary, RoutePicker } from './journey-panel.tsx';
import { filterRange, formatMiles } from './model.ts';
import { RouteSvg } from './route-svg.tsx';

const route = ROUTES[0]!; // eslint-disable-line @typescript-eslint/no-non-null-assertion

describe('Journey (§7.3)', () => {
  it('ranges each filter in the home zone', () => {
    const now = DateTime.fromISO('2027-03-10T03:00:00Z') as DateTime<true>;
    const custom = { from: '2027-01-01', to: '2027-01-05' };
    const range = (p: Parameters<typeof filterRange>[0]) =>
      filterRange(p, 'America/New_York', now, custom);
    expect(range('Today')).toEqual({ from: '2027-03-09', to: '2027-03-09' });
    expect(range('Week').from).toBe('2027-03-08');
    expect(range('Year').from).toBe('2027-01-01');
    expect(range('Custom')).toEqual(custom);
  });

  it('shows miles done and the next city', () => {
    render(
      <ProgressSummary
        journey={{
          route,
          meters: Math.ceil(1002 * METERS_PER_MILE),
          milestones: [],
          complete: false,
        }}
      />,
    );
    expect(screen.getByText('1,002 of 1,415 mi')).toBeTruthy();
    expect(screen.getByText('Next: Jacksonville in 38.0 mi')).toBeTruthy();
    expect(formatMiles(3.46)).toBe('3.4');
  });

  it('draws the fallback map', () => {
    render(<RouteSvg route={route} miles={500} />);
    expect(screen.getByRole('img', { name: /New York → Miami/ })).toBeTruthy();
  });

  it('lets only the commissioner pick', () => {
    const onStart = vi.fn(() => Promise.resolve());
    render(<RoutePicker commissioner={false} onStart={onStart} />).unmount();
    render(<RoutePicker commissioner onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start the Journey' }));
    expect(onStart).toHaveBeenCalledWith('nyc-miami');
  });
});
