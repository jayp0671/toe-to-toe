import { Flag, House, Map, Swords, Users } from 'lucide-react';
import { NavLink } from 'react-router';
import { TabBadge } from './tab-badges.tsx';

const TABS = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/fantasy', label: 'Fantasy', Icon: Swords },
  { to: '/challenges', label: 'Challenges', Icon: Flag },
  { to: '/journey', label: 'Journey', Icon: Map },
  { to: '/crew', label: 'Crew', Icon: Users },
];

export function TabBar() {
  return (
    <nav
      aria-label="Main"
      className="border-border bg-surface pb-safe px-safe fixed inset-x-0 bottom-0 z-10 border-t"
    >
      <ul className="mx-auto flex h-[49px] max-w-[480px]">
        {TABS.map(({ to, label, Icon }) => (
          <li key={to} className="relative flex flex-1 justify-center">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-full min-h-11 w-full flex-col items-center justify-center text-[11px] ${isActive ? 'text-accent-text' : 'text-text-2'}`
              }
            >
              <Icon aria-hidden size={22} strokeWidth={2} />
              {label}
            </NavLink>
            <TabBadge tab={to} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
