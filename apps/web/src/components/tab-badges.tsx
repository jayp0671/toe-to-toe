import { useQuery } from '@tanstack/react-query';
import { useMe } from '../auth/session.tsx';

type Me = NonNullable<ReturnType<typeof useMe>>;

/** A red dot marks open reviews (Fantasy) or unanswered invites (Challenges) (Appendix B4). */
function Dot({ client, userId, tab }: { client: Me['client']; userId: string; tab: string }) {
  const { data } = useQuery({
    queryKey: ['badge', tab, userId],
    refetchInterval: 60_000,
    queryFn: async () => {
      if (tab === '/fantasy') {
        const { data: open, error } = await client
          .from('day_flags')
          .select('id, user_id, review_votes(voter_id)')
          .is('outcome', null);
        if (error) throw new Error(error.message);
        // Mine to vote on: not my own day, not voted yet.
        return open.some(
          (f) => f.user_id !== userId && !f.review_votes.some((v) => v.voter_id === userId),
        );
      }
      const { data: invites, error } = await client
        .from('challenge_entries')
        .select('challenge_id, challenges!inner(status)')
        .eq('user_id', userId)
        .eq('status', 'invited')
        .neq('challenges.status', 'completed');
      if (error) throw new Error(error.message);
      return invites.length > 0;
    },
  });
  if (!data) return null;
  return (
    <span
      role="img"
      aria-label={tab === '/fantasy' ? 'Open review' : 'New invite'}
      className="bg-loss absolute top-1 ml-6 size-2 rounded-full"
    />
  );
}

export function TabBadge({ tab }: { tab: string }) {
  const me = useMe();
  if (!me || (tab !== '/fantasy' && tab !== '/challenges')) return null;
  return <Dot client={me.client} userId={me.profile.id} tab={tab} />;
}
