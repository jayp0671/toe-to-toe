import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import { Sheet } from '../components/sheet.tsx';

interface Props {
  label: string;
  /** The word to type. */
  word: string;
  warning: string;
  onConfirm: () => Promise<void>;
}

/** A destructive commissioner action behind a typed word. */
export function ConfirmAction({ label, word, warning, onConfirm }: Props) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run() {
    setBusy(true);
    setError(undefined);
    try {
      await onConfirm();
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    }
    setBusy(false);
    setTyped('');
  }

  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Sheet open={open} title={label} onClose={() => setOpen(false)}>
        <div className="flex flex-col gap-3 py-2">
          <p>{warning}</p>
          <Field
            label={`Type ${word} to confirm`}
            autoCapitalize="characters"
            autoCorrect="off"
            value={typed}
            error={error}
            onChange={(event) => setTyped(event.target.value)}
          />
          <Button
            variant="destructive"
            disabled={typed !== word}
            loading={busy}
            onClick={() => void run()}
          >
            Confirm
          </Button>
        </div>
      </Sheet>
    </>
  );
}
