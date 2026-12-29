import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import { Sheet } from '../components/sheet.tsx';

/** Deleting asks for the word DELETE, typed. */
export function DeleteAccount({ onDelete }: { onDelete: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    setBusy(true);
    setError(undefined);
    try {
      await onDelete();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete. Try again.');
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Delete account
      </Button>
      <Sheet open={open} title="Delete account" onClose={() => setOpen(false)}>
        <div className="flex flex-col gap-3 py-2">
          <p>This removes your account and Health totals for good. It can't be undone.</p>
          <Field
            label="Type DELETE to confirm"
            autoCapitalize="characters"
            autoCorrect="off"
            value={typed}
            error={error}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Button
            variant="destructive"
            disabled={typed !== 'DELETE'}
            loading={busy}
            onClick={() => void remove()}
          >
            Delete my account
          </Button>
        </div>
      </Sheet>
    </>
  );
}
