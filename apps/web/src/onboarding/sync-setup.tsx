import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';
import { useTodaySteps } from './use-first-sync.ts';

const shortcutUrl = import.meta.env.VITE_SHORTCUT_URL as string | undefined;

/** Copy the key, get the Shortcut, run it once. Used by onboarding and Settings → Sync health. */
export function SyncSetup({ client, userId }: { client: Client; userId: string }) {
  const [key, setKey] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const steps = useTodaySteps(client, userId).data;

  async function copyKey() {
    setBusy(true);
    setMessage(undefined);
    try {
      // Keys are stored hashed, so an existing one can't be shown again: make a new one.
      const next = key ?? (await apiPost<{ key: string }>(client, 'sync-key/rotate')).key;
      setKey(next);
      await navigator.clipboard.writeText(next);
      setMessage('Key copied.');
    } catch (e) {
      setMessage(
        e instanceof DOMException
          ? 'Press and hold the key to copy it.'
          : 'Could not make a key. Try again.',
      );
    }
    setBusy(false);
  }

  return (
    <ol className="flex flex-col gap-3">
      <li className="rounded-card bg-surface flex flex-col gap-2 p-4">
        <p>1. Copy your sync key. A new key replaces any old one.</p>
        <Button loading={busy} onClick={() => void copyKey()}>
          Copy sync key
        </Button>
        {key && (
          <code data-testid="sync-key" className="text-footnote break-all select-all">
            {key}
          </code>
        )}
        {message && (
          <p role="status" className="text-footnote text-text-2">
            {message}
          </p>
        )}
      </li>
      <li className="rounded-card bg-surface flex flex-col gap-2 p-4">
        <p>2. Get the Shortcut and paste the key when it asks.</p>
        {shortcutUrl ? (
          <a href={shortcutUrl} className="text-accent-text min-h-11 underline">
            Get the Shortcut
          </a>
        ) : (
          <p className="text-warn text-footnote">Ask Jay for the Shortcut link.</p>
        )}
      </li>
      <li className="rounded-card bg-surface flex flex-col gap-2 p-4">
        <p>3. Run it once and allow Health access for steps, flights and distance.</p>
        <p role="status" className="font-semibold">
          {steps == null
            ? 'Waiting for your first sync…'
            : `Got it: ${steps.toLocaleString('en-US')} steps`}
        </p>
      </li>
    </ol>
  );
}
