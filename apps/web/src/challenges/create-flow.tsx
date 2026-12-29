import { CHALLENGE_MAX_DAYS, formatPoints, ScoringConfigSchema } from '@t2t/engine';
import type { ChallengeCreate } from '@t2t/engine';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { Avatar } from '../components/avatar.tsx';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import type { Member } from '../crew/crew-data.ts';
import { toHundredths } from '../fantasy/settings-form.tsx';
import { avatarProps } from '../profile/avatar-value.ts';
import { KIND_HELP, KIND_NAMES, shortDate } from './model.ts';

const STEPS = ['Type', 'Players', 'Duration', 'Scoring', 'Review'] as const;
const VALUES = [
  ['bonusHundredths', '10K bonus'],
  ['under5000Hundredths', 'Penalty under 5,000'],
  ['under2500Hundredths', 'Penalty under 2,500'],
  ['flightHundredths', 'Points per flight'],
] as const;
const DEFAULTS = ScoringConfigSchema.parse({});
const KINDS = ['race', 'king_of_the_hill'] as const;
const row = 'rounded-card bg-surface flex min-h-11 items-center justify-between gap-3 p-4';

export function CreateFlow({
  crewId,
  members,
  userId,
  today,
  onCreate,
}: {
  crewId: string;
  members: readonly Member[];
  userId: string;
  today: string;
  onCreate: (input: ChallengeCreate) => Promise<void>;
}) {
  const [step, setStep] = useState(0);
  const [type, setType] = useState<(typeof KINDS)[number]>('race');
  const [invitees, setInvitees] = useState<string[]>([]);
  const day = (offset: number) =>
    DateTime.fromISO(today, { zone: 'utc' }).plus({ days: offset }).toISODate() as string;
  const [start, setStart] = useState(() => day(1));
  const [days, setDays] = useState('3');
  const [values, setValues] = useState(() =>
    Object.fromEntries(VALUES.map(([key]) => [key, formatPoints(DEFAULTS[key])])),
  );
  const [flightsOn, setFlights] = useState(false);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const others = members.filter((m) => m.id !== userId);

  const count = Number(days);
  const scoring = {
    ...Object.fromEntries(VALUES.map(([key]) => [key, toHundredths(values[key] ?? '')])),
    flightsOn,
  };
  const parsed = ScoringConfigSchema.safeParse(scoring);

  const problem = [
    undefined,
    invitees.length === 0 ? 'Pick at least one person.' : undefined,
    !(Number.isInteger(count) && count >= 1 && count <= CHALLENGE_MAX_DAYS)
      ? `Choose 1 to ${CHALLENGE_MAX_DAYS} days.`
      : start < today || start > day(30)
        ? 'Start between today and 30 days from now.'
        : undefined,
    parsed.success ? undefined : 'Use numbers like 5 or 5.25.',
    undefined,
  ][step];

  async function send() {
    if (!parsed.success) return;
    setBusy(true);
    try {
      await onCreate({
        crew_id: crewId,
        type,
        invitees,
        start_date: start,
        days: count,
        scoring: parsed.data,
      });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not start it. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-headline">
        {STEPS[step]} <span className="text-footnote text-text-2">{step + 1} of 5</span>
      </h2>
      {step === 0 &&
        KINDS.map((kind) => (
          <label key={kind} className={row}>
            <span>
              <span className="block font-semibold">{KIND_NAMES[kind]}</span>
              <span className="text-footnote text-text-2">{KIND_HELP[kind]}</span>
            </span>
            <input
              type="radio"
              name="kind"
              checked={type === kind}
              onChange={() => setType(kind)}
              className="size-6 shrink-0"
            />
          </label>
        ))}
      {step === 1 &&
        (others.length === 0 ? (
          <p className="text-text-2">Invite friends to your crew first.</p>
        ) : (
          others.map((m) => (
            <label key={m.id} className={row}>
              <span className="flex items-center gap-3">
                <Avatar name={m.name} color={m.color} {...avatarProps(m.avatar_url)} />
                {m.name}
              </span>
              <input
                type="checkbox"
                checked={invitees.includes(m.id)}
                onChange={(event) =>
                  setInvitees(
                    event.target.checked
                      ? [...invitees, m.id]
                      : invitees.filter((id) => id !== m.id),
                  )
                }
                className="size-6"
              />
            </label>
          ))
        ))}
      {step === 2 && (
        <>
          <Field
            label="Start date"
            type="date"
            min={today}
            max={day(30)}
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
          <Field
            label="Number of days"
            inputMode="numeric"
            value={days}
            onChange={(event) => setDays(event.target.value)}
          />
        </>
      )}
      {step === 3 && (
        <>
          {VALUES.map(([key, label]) => (
            <Field
              key={key}
              label={label}
              inputMode="decimal"
              value={values[key] ?? ''}
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
            />
          ))}
          <label className={row}>
            Flights score points
            <input
              type="checkbox"
              checked={flightsOn}
              onChange={(event) => setFlights(event.target.checked)}
              className="size-6"
            />
          </label>
        </>
      )}
      {step === 4 && (
        <dl className="rounded-card bg-surface grid grid-cols-2 gap-2 p-4">
          <dt>Type</dt>
          <dd>{KIND_NAMES[type]}</dd>
          <dt>Players</dt>
          <dd>
            {others
              .filter((m) => invitees.includes(m.id))
              .map((m) => m.name)
              .join(', ')}
          </dd>
          <dt>Dates</dt>
          <dd>
            {shortDate(start)}, {count} {count === 1 ? 'day' : 'days'}
          </dd>
          <dt>10K bonus</dt>
          <dd>{values.bonusHundredths}</dd>
          <dt>Flights</dt>
          <dd>{flightsOn ? 'On' : 'Off'}</dd>
        </dl>
      )}
      {(problem || message) && (
        <p role="status" className="text-footnote text-text-2">
          {message ?? problem}
        </p>
      )}
      {step < 4 ? (
        <Button disabled={Boolean(problem)} onClick={() => setStep(step + 1)}>
          Next
        </Button>
      ) : (
        <Button loading={busy} onClick={() => void send()}>
          Send invites
        </Button>
      )}
      {step > 0 && (
        <Button variant="secondary" onClick={() => setStep(step - 1)}>
          Back
        </Button>
      )}
    </div>
  );
}
