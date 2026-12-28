import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Avatar } from './avatar.tsx';
import { Button } from './button.tsx';
import { Card } from './card.tsx';
import { EmptyState } from './empty-state.tsx';
import { ProgressRing } from './progress-ring.tsx';
import { SegmentedControl } from './segmented-control.tsx';
import { Sheet } from './sheet.tsx';
import { Skeleton } from './skeleton.tsx';
import { StatusPill } from './status-pill.tsx';
import { SyncChip, syncChipState } from './sync-chip.tsx';
import { Toast } from './toast.tsx';

describe('Button', () => {
  it('clicks', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each(['loading', 'disabled'] as const)('does not click while %s', (state) => {
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} {...{ [state]: true }}>
        Go
      </Button>,
    );
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Go' });
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe(state === 'loading' ? 'true' : null);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Card', () => {
  it('shows caption, title and action', () => {
    render(
      <Card caption="Today" title="Game" action={<button>More</button>}>
        body
      </Card>,
    );
    expect(screen.getByRole('heading', { name: 'Game' })).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
  });
});

describe('StatusPill', () => {
  it.each([
    ['live', 'Live'],
    ['finalizing', 'Finalizing'],
    ['final', 'Final'],
    ['review', 'Review'],
    ['bye', 'Bye'],
    ['rest', 'Rest'],
  ] as const)('%s reads %s', (status, label) => {
    render(<StatusPill status={status} />);
    expect(screen.getByText(label)).toBeTruthy();
  });
});

describe('SyncChip', () => {
  const now = '2027-01-12T18:00:00Z';

  it.each([
    [null, 'stale', 'Never synced'],
    ['2027-01-12T17:59:40Z', 'fresh', 'Synced just now'],
    ['2027-01-12T17:56:00Z', 'fresh', 'Synced 4 min ago'],
    ['2027-01-12T15:00:01Z', 'fresh', 'Synced 2 h ago'],
    ['2027-01-12T15:00:00Z', 'aging', 'Synced 3 h ago'],
    ['2027-01-12T06:00:00Z', 'aging', 'Synced 12 h ago'],
    ['2027-01-12T05:59:00Z', 'stale', 'Synced 12 h ago'],
    ['2027-01-10T18:00:00Z', 'stale', 'Synced 2 d ago'],
  ] as const)('%s is %s', (lastSyncedAt, tone, label) => {
    expect(syncChipState(lastSyncedAt, now)).toEqual({ tone, label });
  });

  it('opens sync health on tap', () => {
    const onClick = vi.fn();
    render(<SyncChip lastSyncedAt={null} now={now} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Never synced. Open sync health' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('ProgressRing', () => {
  it('reads steps and percent', () => {
    render(<ProgressRing steps={8431} />);
    expect(screen.getByRole('img', { name: '8,431 steps, 84 percent of 10,000' })).toBeTruthy();
    expect(screen.getByText('steps')).toBeTruthy();
  });

  it('shows the overflow past 10K', () => {
    render(<ProgressRing steps={12638} />);
    expect(screen.getByText('+2,638')).toBeTruthy();
  });
});

describe('Avatar', () => {
  it('shows initials, emoji or photo', () => {
    render(
      <>
        <Avatar name="Priya Rao" />
        <Avatar name="Sam" emoji="🦊" />
        <Avatar name="Maya" photoUrl="/maya.jpg" />
        <Avatar name="Gone" former />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Priya Rao' }).textContent).toBe('PR');
    expect(screen.getByRole('img', { name: 'Sam' }).textContent).toBe('🦊');
    expect(screen.getByRole('img', { name: 'Maya' }).querySelector('img')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Gone, former player' })).toBeTruthy();
  });
});

describe('SegmentedControl', () => {
  it('marks the selected option and reports changes', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Period"
        options={['Week', 'Month']}
        value="Week"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Week' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(onChange).toHaveBeenCalledWith('Month');
  });
});

describe('Sheet', () => {
  it('renders only when open and closes', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Sheet open={false} title="Early Bird" onClose={onClose}>
        x
      </Sheet>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(
      <Sheet open title="Early Bird" onClose={onClose}>
        x
      </Sheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Early Bird' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Toast, Skeleton, EmptyState', () => {
  it('have accessible roles', () => {
    const onAction = vi.fn();
    render(
      <>
        <Toast message="Saved" />
        <Toast message="Failed" tone="error" />
        <Skeleton label="Loading games" />
        <EmptyState message="No challenges yet." actionLabel="Start" onAction={onAction} />
      </>,
    );
    expect(screen.getByText('Saved').getAttribute('role')).toBe('status');
    expect(screen.getByText('Failed').getAttribute('role')).toBe('alert');
    expect(screen.getByRole('status', { name: 'Loading games' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onAction).toHaveBeenCalledOnce();
  });
});
