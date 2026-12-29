import { CircleUserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useMe } from '../auth/session.tsx';
import { avatarProps } from '../profile/avatar-value.ts';
import { Avatar } from './avatar.tsx';

/** Top bar plus content for one screen (docs/PLAN.md Appendix B4). */
export function Screen({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const me = useMe();
  return (
    <>
      <header className="bg-bg sticky top-0 z-10 flex min-h-11 items-center justify-between gap-3 px-4 pt-2">
        <h1 className="text-title flex-1">{title}</h1>
        {action}
        <Link
          to="/profile"
          aria-label="Open profile"
          className="flex size-11 items-center justify-center"
        >
          {me ? (
            <span aria-hidden>
              <Avatar name={me.profile.display_name} {...avatarProps(me.profile.avatar_url)} />
            </span>
          ) : (
            <CircleUserRound aria-hidden size={32} />
          )}
        </Link>
      </header>
      <main className="flex flex-col gap-3 px-4 py-3">{children}</main>
    </>
  );
}
