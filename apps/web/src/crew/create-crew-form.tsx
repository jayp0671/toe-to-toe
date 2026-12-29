import { useState, type FormEvent } from 'react';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import { apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';

export function CreateCrewForm({
  client,
  onCreated,
}: {
  client: Client;
  onCreated: () => unknown;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await apiPost(client, 'crew/create', { name });
      await onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field
        label="Crew name"
        required
        maxLength={40}
        value={name}
        error={error}
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" variant="secondary" loading={busy}>
        Create crew
      </Button>
    </form>
  );
}
