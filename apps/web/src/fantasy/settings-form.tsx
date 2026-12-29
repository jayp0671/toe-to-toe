import { formatPoints, MODIFIERS, type ModifierConfig, type ScoringConfig } from '@t2t/engine';
import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Field } from '../components/field.tsx';
import type { ManagedSeason } from './commissioner-data.ts';
import { MODIFIER_NAMES } from './model.ts';

export interface Settings {
  scoring: ScoringConfig;
  modifiers: ModifierConfig;
  crew_game_on: boolean;
}

/** "5", "5.5" or "5.25" as integer hundredths, without floats. */
export function toHundredths(text: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return value <= 100_000 ? value : null;
}

const VALUES = [
  ['bonusHundredths', '10K bonus'],
  ['under5000Hundredths', 'Penalty under 5,000'],
  ['under2500Hundredths', 'Penalty under 2,500'],
  ['flightHundredths', 'Points per flight'],
] as const;

function Toggle(props: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3">
      {props.label}
      <input
        type="checkbox"
        checked={props.on}
        onChange={(event) => props.onChange(event.target.checked)}
        className="size-6"
      />
    </label>
  );
}

export function SettingsForm({
  season,
  onSave,
}: {
  season: ManagedSeason;
  onSave: (settings: Settings) => Promise<void>;
}) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(VALUES.map(([key]) => [key, formatPoints(season.scoring[key])])),
  );
  const [flightsOn, setFlights] = useState(season.scoring.flightsOn);
  const [modifiers, setModifiers] = useState(season.modifiers);
  const [crewGame, setCrewGame] = useState(season.crewGameOn);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save() {
    const parsed = VALUES.map(([key]) => [key, toHundredths(values[key] ?? '')] as const);
    if (parsed.some(([, v]) => v === null)) {
      setMessage('Use numbers like 5 or 5.25.');
      return;
    }
    setBusy(true);
    try {
      await onSave({
        scoring: { ...(Object.fromEntries(parsed) as unknown as ScoringConfig), flightsOn },
        modifiers,
        crew_game_on: crewGame,
      });
      setMessage('Saved.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save. Try again.');
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {VALUES.map(([key, label]) => (
        <Field
          key={key}
          label={label}
          inputMode="decimal"
          value={values[key] ?? ''}
          onChange={(event) => setValues({ ...values, [key]: event.target.value })}
        />
      ))}
      <Toggle label="Flights score points" on={flightsOn} onChange={setFlights} />
      <Toggle label="Crew Game" on={crewGame} onChange={setCrewGame} />
      <Toggle
        label="Modifiers"
        on={modifiers.enabled}
        onChange={(enabled) => setModifiers({ ...modifiers, enabled })}
      />
      {modifiers.enabled && (
        <fieldset className="flex flex-col gap-1 pl-3">
          <legend className="sr-only">Modifier settings</legend>
          <label className="flex min-h-11 items-center justify-between gap-3">
            How often
            <select
              value={modifiers.frequency}
              onChange={(event) =>
                setModifiers({
                  ...modifiers,
                  frequency: event.target.value as ModifierConfig['frequency'],
                })
              }
              className="rounded-chip bg-surface-2 min-h-11 px-2"
            >
              <option value="low">Low (2)</option>
              <option value="medium">Medium (4)</option>
              <option value="high">High (8)</option>
            </select>
          </label>
          {MODIFIERS.map((type) => (
            <Toggle
              key={type}
              label={MODIFIER_NAMES[type] ?? type}
              on={modifiers.types.includes(type)}
              onChange={(on) =>
                setModifiers({
                  ...modifiers,
                  types: MODIFIERS.filter((t) => (t === type ? on : modifiers.types.includes(t))),
                })
              }
            />
          ))}
          <Toggle
            label="Also in the playoffs"
            on={modifiers.playoffs}
            onChange={(playoffs) => setModifiers({ ...modifiers, playoffs })}
          />
        </fieldset>
      )}
      <Button loading={busy} onClick={() => void save()}>
        Save settings
      </Button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export function SettingsSummary({ season }: { season: ManagedSeason }) {
  const { scoring, modifiers } = season;
  return (
    <dl className="grid grid-cols-2 gap-1">
      {VALUES.map(([key, label]) => (
        <div key={key} className="contents">
          <dt>{label}</dt>
          <dd>{formatPoints(scoring[key])}</dd>
        </div>
      ))}
      <dt>Flights</dt>
      <dd>{scoring.flightsOn ? 'On' : 'Off'}</dd>
      <dt>Crew Game</dt>
      <dd>{season.crewGameOn ? 'On' : 'Off'}</dd>
      <dt>Modifiers</dt>
      <dd>{modifiers.enabled ? modifiers.frequency : 'Off'}</dd>
    </dl>
  );
}
