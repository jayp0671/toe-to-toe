import { useState } from 'react';
import { systemClock } from '@t2t/engine';
import { Avatar } from '../components/avatar.tsx';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { ProgressRing } from '../components/progress-ring.tsx';
import { Screen } from '../components/screen.tsx';
import { SegmentedControl } from '../components/segmented-control.tsx';
import { Sheet } from '../components/sheet.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { StatusPill } from '../components/status-pill.tsx';
import { SyncChip } from '../components/sync-chip.tsx';
import { Toast } from '../components/toast.tsx';

/** /dev/components: every component in every state. */
export function ComponentsScreen() {
  const [period, setPeriod] = useState<'Week' | 'Month' | 'Year'>('Week');
  const [open, setOpen] = useState(false);
  const now = systemClock.now();
  const hoursAgo = (hours: number) => now.minus({ hours }).toISO();
  return (
    <Screen title="Components">
      <Card caption="Button">
        <div className="flex flex-col gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="destructive">Destructive</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Card>
      <Card caption="Card" title="Title" action={<StatusPill status="live" />}>
        Body
      </Card>
      <Card caption="StatusPill">
        <div className="flex flex-wrap gap-2">
          {(['live', 'finalizing', 'final', 'review', 'bye', 'rest'] as const).map((status) => (
            <StatusPill key={status} status={status} />
          ))}
        </div>
      </Card>
      <Card caption="SyncChip">
        <div className="flex flex-col items-start">
          {[hoursAgo(0.1), hoursAgo(5), hoursAgo(30), null].map((at) => (
            <SyncChip key={at ?? 'never'} lastSyncedAt={at} now={now.toISO()} />
          ))}
        </div>
      </Card>
      <Card caption="ProgressRing">
        <ProgressRing steps={8431} />
        <ProgressRing steps={12638} />
      </Card>
      <Card caption="Avatar">
        <div className="flex flex-wrap items-center gap-2">
          {([24, 32, 48, 72] as const).map((size, i) => (
            <Avatar key={size} name="Priya Rao" color={i} size={size} />
          ))}
          <Avatar name="Sam" emoji="🦊" color={4} size={48} />
          <Avatar name="Maya" photoUrl="/icons/manifest-icon-192.maskable.png" size={48} />
          <Avatar name="Gone" former size={48} />
        </div>
      </Card>
      <SegmentedControl
        label="Period"
        options={['Week', 'Month', 'Year']}
        value={period}
        onChange={setPeriod}
      />
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open sheet
      </Button>
      <Sheet open={open} title="Early Bird" onClose={() => setOpen(false)}>
        <p>Steps before 9 AM count 1.5×.</p>
      </Sheet>
      <Toast message="Saved" />
      <Toast message="Could not save. Try again." tone="error" />
      <Skeleton />
      <EmptyState message="No challenges yet. Start a 3-day Race?" actionLabel="Start" />
    </Screen>
  );
}
