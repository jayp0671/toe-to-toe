import { systemClock } from '@t2t/engine';
import { useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../components/avatar.tsx';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { Sheet } from '../components/sheet.tsx';
import { syncChipState } from '../components/sync-chip.tsx';
import { avatarProps } from '../profile/avatar-value.ts';
import type { Crew } from './crew-data.ts';

interface Props {
  crew: Crew;
  userId: string;
  onLeave: (crewId: string) => Promise<void>;
}

/** Members with "last synced", the invite, and leaving. */
export function CrewCard({ crew, userId, onLeave }: Props) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const now = systemClock.now().toISO();
  const link = `${window.location.origin}/join/${crew.invite_code}`;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: crew.name, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      }
    } catch {
      // The share sheet was closed, or copying was refused; the link is on screen.
    }
  }

  async function leave() {
    setConfirming(false);
    try {
      await onLeave(crew.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not leave.');
    }
  }

  return (
    <Card title={crew.name} caption={`${crew.members.length} of 12 members`}>
      <ul aria-label="Members" className="flex flex-col gap-2">
        {crew.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar name={m.name} color={m.color} size={48} {...avatarProps(m.avatar_url)} />
            <Link to={`/crew/member/${m.id}`} className="min-h-11 min-w-0 flex-1">
              <span className="block">
                {m.name}
                {m.id === userId && ' (you)'}
                {m.commissioner && (
                  <span className="text-footnote text-text-2"> · Commissioner</span>
                )}
              </span>
              <span className="text-footnote text-text-2">
                {m.steps.toLocaleString('en-US')} steps today
                {m.record && ` · ${m.record}`} · {syncChipState(m.last_sync_at, now).label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/crew/records" className="text-accent-text flex min-h-11 items-center">
        Record book and trophy room
      </Link>
      <div className="mt-4 flex flex-col gap-2">
        <p className="text-footnote text-text-2 break-all">
          Invite code <strong data-testid="invite-code">{crew.invite_code}</strong> · {link}
        </p>
        <Button onClick={() => void share()}>{copied ? 'Link copied' : 'Share invite link'}</Button>
        <Button variant="destructive" onClick={() => setConfirming(true)}>
          Leave crew
        </Button>
        {error && (
          <p role="alert" className="text-loss">
            {error}
          </p>
        )}
      </div>
      <Sheet open={confirming} title={`Leave ${crew.name}?`} onClose={() => setConfirming(false)}>
        <Button variant="destructive" onClick={() => void leave()}>
          Yes, leave
        </Button>
      </Sheet>
    </Card>
  );
}
