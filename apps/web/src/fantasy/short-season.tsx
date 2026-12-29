import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { Field } from '../components/field.tsx';

/** Start a first season mid-month (docs/PLAN.md §5.8, "short-season start"). */
export function ShortSeason({
  window,
  onStart,
}: {
  window: { min: string; max: string };
  onStart: (startDate: string) => Promise<unknown>;
}) {
  const [date, setDate] = useState(window.min);
  const [error, setError] = useState('');
  return (
    <Card title="Short first season">
      <div className="flex flex-col gap-2">
        <p className="text-text-2">
          Start this month instead of waiting for the 1st. Sign-ups lock at 8 PM the night before,
          with at least 4 players (more than 5 needs 14 days left).
        </p>
        <Field
          label="First game day"
          type="date"
          min={window.min}
          max={window.max}
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Button
          onClick={() => {
            setError('');
            onStart(date).catch((e: unknown) =>
              setError(e instanceof Error ? e.message : 'Could not start it.'),
            );
          }}
        >
          Open sign-ups
        </Button>
        {error && (
          <p role="alert" className="text-loss">
            {error}
          </p>
        )}
      </div>
    </Card>
  );
}
