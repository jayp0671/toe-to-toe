import { NOTIFICATION_TYPES, type NotificationType } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';
import { enablePush } from '../onboarding/push.ts';

export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  matchup: "Today's matchup",
  modifier: 'Modifier revealed',
  lead_change: 'Opponent took the lead',
  near_10k: 'Within 500 steps of 10K',
  close_game: 'Close game, 2 hours left',
  sync_final: 'Sync your final score',
  open_to_lock: 'Open the app to lock in',
  final_result: 'Final result',
  review: 'Day flagged or review opened',
  clinched: 'Clinched or eliminated',
  nudge: 'Nudges',
  challenge: 'Challenges',
  journey: 'Journey milestones',
};

type Prefs = Partial<Record<NotificationType, boolean>>;

export function NotificationSettings({ client }: { client: Client }) {
  const [edited, setEdited] = useState<Prefs>();
  const [error, setError] = useState<string>();
  const devices = useQuery({
    queryKey: ['push-prefs'],
    queryFn: async () => {
      const { data, error: failed } = await client.from('push_subscriptions').select('prefs');
      if (failed) throw new Error(failed.message);
      return data;
    },
  });
  const device = devices.data?.[0];
  const prefs = edited ?? (device?.prefs as Prefs | undefined) ?? {};

  async function toggle(type: NotificationType, on: boolean) {
    const next = { ...prefs, [type]: on };
    setEdited(next);
    setError(undefined);
    try {
      await apiPost(client, 'push/prefs', { prefs: next });
    } catch {
      setEdited(prefs);
      setError('Could not save. Try again.');
    }
  }

  async function turnOn() {
    setError(undefined);
    try {
      const permission = await enablePush(client);
      if (permission !== 'granted') setError('Allow notifications in your phone settings.');
      await devices.refetch();
    } catch {
      setError('Could not turn on notifications.');
    }
  }

  return (
    <Card title="Notifications">
      {!device && !devices.isPending && (
        <Button variant="secondary" onClick={() => void turnOn()}>
          Turn on notifications
        </Button>
      )}
      {NOTIFICATION_TYPES.map((type) => (
        <label key={type} className="flex min-h-11 items-center justify-between gap-3">
          {NOTIFICATION_LABELS[type]}
          <input
            type="checkbox"
            role="switch"
            disabled={!device}
            checked={prefs[type] !== false}
            onChange={(event) => void toggle(type, event.target.checked)}
            className="accent-accent-text size-6"
          />
        </label>
      ))}
      {error && (
        <p role="alert" className="text-loss">
          {error}
        </p>
      )}
    </Card>
  );
}
