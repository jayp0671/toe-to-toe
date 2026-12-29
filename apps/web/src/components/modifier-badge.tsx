import { MODIFIER_INFO, type ModifierId } from '@t2t/engine';
import { useState } from 'react';
import { Sheet } from './sheet.tsx';

interface Props {
  type: ModifierId;
  when: 'Today' | 'Tomorrow';
}

/** The revealed modifier, with what it does one tap away (docs/PLAN.md §5.4). */
export function ModifierBadge({ type, when }: Props) {
  const [open, setOpen] = useState(false);
  const { name, effect } = MODIFIER_INFO[type];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-surface text-modifier flex min-h-11 items-center gap-2 self-start rounded-full px-4 font-semibold"
      >
        {when}: {name}
      </button>
      <Sheet open={open} title={name} onClose={() => setOpen(false)}>
        <p className="mt-2">
          {when}, {effect}
        </p>
        <p className="text-footnote text-text-2 mt-2">
          It applies to every game that day, the Crew Game included.
        </p>
      </Sheet>
    </>
  );
}
