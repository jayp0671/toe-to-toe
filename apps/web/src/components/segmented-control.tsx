import { useId } from 'react';

interface Props<T extends string> {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({ label, options, value, onChange }: Props<T>) {
  const name = useId();
  return (
    <fieldset className="rounded-card bg-surface-2 flex gap-1 p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option}
          className="rounded-chip has-checked:bg-surface has-focus-visible:outline-accent-text text-callout flex min-h-11 flex-1 items-center justify-center has-checked:font-semibold has-focus-visible:outline-2"
        >
          <input
            type="radio"
            name={name}
            checked={option === value}
            onChange={() => onChange(option)}
            className="sr-only"
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}
