import { useId, type InputHTMLAttributes } from 'react';

export const inputClass =
  'rounded-card bg-surface-2 text-text border-border h-12 w-full min-w-0 border px-3';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | undefined };

export function Field({ label, error, ...props }: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-footnote text-text-2">
        {label}
      </label>
      <input
        id={id}
        {...props}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClass}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-footnote text-loss">
          {error}
        </p>
      )}
    </div>
  );
}
