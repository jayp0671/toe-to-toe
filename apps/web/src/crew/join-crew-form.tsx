import { useState, type FormEvent } from 'react';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import { apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';

interface Preview {
  name: string;
  members: number;
}

interface Props {
  client: Client;
  initialCode?: string;
  onJoined: () => unknown;
}

/** Code (or invite link) → crew preview → Join. */
export function JoinCrewForm({ client, initialCode = '', onJoined }: Props) {
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    // Accept a pasted invite link as well as a bare code.
    const invite_code = code.trim().split('/').filter(Boolean).pop() ?? '';
    try {
      if (preview) {
        await apiPost(client, 'crew/join', { invite_code });
        await onJoined();
      } else {
        setPreview(await apiPost<Preview>(client, 'crew/preview', { invite_code }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field
        label="Invite code or link"
        autoCapitalize="characters"
        autoCorrect="off"
        required
        value={code}
        error={error}
        onChange={(event) => {
          setCode(event.target.value);
          setPreview(null);
        }}
      />
      {preview && (
        <p>
          {preview.name} · {preview.members} of 12 members
        </p>
      )}
      <Button type="submit" loading={busy}>
        {preview ? `Join ${preview.name}` : 'Find crew'}
      </Button>
    </form>
  );
}
