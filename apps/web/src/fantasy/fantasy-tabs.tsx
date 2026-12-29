const TABS = [
  'Matchup',
  'Schedule',
  'Standings',
  'Bracket',
  'Stats',
  'History',
  'Reviews',
] as const;
export type FantasyTab = (typeof TABS)[number];

/** Scrolling chips (docs/PLAN.md Appendix B7). */
export function FantasyTabs({
  value,
  onChange,
}: {
  value: FantasyTab;
  onChange: (tab: FantasyTab) => void;
}) {
  return (
    // A div: browsers don't let a fieldset scroll its contents.
    <div
      role="radiogroup"
      aria-label="Fantasy section"
      className="-mx-4 flex gap-2 overflow-x-auto px-4"
    >
      {TABS.map((tab) => (
        <label
          key={tab}
          className="bg-surface has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-accent-text relative flex min-h-11 shrink-0 items-center rounded-full px-4 has-checked:font-semibold has-focus-visible:outline-2"
        >
          <input
            type="radio"
            name="fantasy-tab"
            checked={tab === value}
            onChange={() => onChange(tab)}
            className="sr-only"
          />
          {tab}
        </label>
      ))}
    </div>
  );
}
