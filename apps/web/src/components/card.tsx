import type { ReactNode } from 'react';

interface Props {
  caption?: string;
  title?: string;
  action?: ReactNode;
  children?: ReactNode;
}

export function Card({ caption, title, action, children }: Props) {
  return (
    <section className="rounded-card bg-surface shadow-card p-4">
      {(caption || title || action) && (
        <header className="mb-2 flex items-start justify-between gap-3">
          <div>
            {caption && <p className="text-caption text-text-2">{caption}</p>}
            {title && <h2 className="text-headline">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
