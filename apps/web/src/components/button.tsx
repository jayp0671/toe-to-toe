import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-accent text-on-accent',
  secondary: 'bg-surface-2 text-text',
  destructive: 'bg-surface-2 text-loss',
} as const;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  loading?: boolean;
};

export function Button({ variant = 'primary', loading, disabled, children, ...props }: Props) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`rounded-card flex h-[50px] w-full min-w-11 items-center justify-center gap-2 px-4 font-semibold disabled:opacity-40 ${VARIANTS[variant]}`}
    >
      {loading && <LoaderCircle aria-hidden size={18} className="animate-spin" />}
      {children}
    </button>
  );
}
