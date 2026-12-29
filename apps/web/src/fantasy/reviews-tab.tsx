import { COMMENT_MAX, type FlagReason } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useState, type FormEvent } from 'react';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Field } from '../components/field.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';
import type { FantasyData } from './fantasy-data.ts';
import { playerOf } from './model.ts';

export interface Review {
  id: string;
  userId: string;
  date: string;
  steps: number;
  reasons: FlagReason[];
  note: string | null;
  closesAt: string;
  outcome: 'stands' | 'voided' | null;
  votes: { voterId: string; vote: 'void' | 'stand' }[];
}

const REASONS: Record<FlagReason, string> = {
  over_40k: 'Over 40,000 steps',
  over_average: 'Over 2.5× their 30-day average',
  hour_over_12k: 'Over 12,000 steps in one hour',
};

interface ViewProps {
  data: FantasyData;
  reviews: Review[];
  userId: string;
  now: string;
  onVote: (id: string, vote: 'void' | 'stand') => Promise<void>;
  onNote: (id: string, text: string) => Promise<void>;
}

export function ReviewsView({ data, reviews, userId, now, onVote, onNote }: ViewProps) {
  if (reviews.length === 0) return <EmptyState message="No days under review." />;
  return (
    <ul aria-label="Reviews" className="flex flex-col gap-3">
      {reviews.map((review) => (
        <li key={review.id}>
          <ReviewCard
            data={data}
            review={review}
            userId={userId}
            now={now}
            onVote={onVote}
            onNote={onNote}
          />
        </li>
      ))}
    </ul>
  );
}

function ReviewCard({
  data,
  review,
  userId,
  now,
  onVote,
  onNote,
}: Omit<ViewProps, 'reviews'> & { review: Review }) {
  const [note, setNote] = useState(review.note ?? '');
  const [error, setError] = useState<string>();
  const mine = review.userId === userId;
  const open = review.outcome === null && DateTime.fromISO(now) < DateTime.fromISO(review.closesAt);
  const playing = data.players.some((p) => p.id === userId);
  const voted = review.votes.find((v) => v.voterId === userId)?.vote;
  const voids = review.votes.filter((v) => v.vote === 'void').length;
  const day = DateTime.fromISO(review.date).toFormat('cccc, LLL d', { locale: 'en-US' });

  const send = async (action: () => Promise<void>) => {
    setError(undefined);
    try {
      await action();
    } catch {
      setError('Could not save. Try again.');
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (note.trim()) void send(() => onNote(review.id, note.trim()));
  };

  return (
    <Card
      caption={day}
      title={`${mine ? 'Your' : `${playerOf(data, review.userId).name}’s`} day: ${review.steps.toLocaleString('en-US')} steps`}
    >
      <p className="text-modifier text-footnote">
        {review.reasons.map((r) => REASONS[r]).join(' · ')}
      </p>
      {review.note && <p className="mt-2">“{review.note}”</p>}
      <p className="text-footnote text-text-2 mt-2">
        {review.outcome === 'voided'
          ? 'Voided: scored as 0 steps.'
          : review.outcome === 'stands'
            ? 'The day stands.'
            : `${voids} void ${voids === 1 ? 'vote' : 'votes'}. Closes ${DateTime.fromISO(review.closesAt).toFormat('ccc h:mm a', { locale: 'en-US' })}.`}
      </p>
      {open && !mine && playing && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(['stand', 'void'] as const).map((vote) => (
            <Button
              key={vote}
              variant={voted === vote ? 'primary' : 'secondary'}
              aria-pressed={voted === vote}
              onClick={() => void send(() => onVote(review.id, vote))}
            >
              {vote === 'void' ? 'Void' : 'Let it stand'}
            </Button>
          ))}
        </div>
      )}
      {open && mine && (
        <form onSubmit={save} className="mt-3 flex flex-col gap-2">
          <Field
            label="Explain your day"
            value={note}
            maxLength={COMMENT_MAX}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" variant="secondary">
            Save note
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-loss">
          {error}
        </p>
      )}
    </Card>
  );
}

export function ReviewsTab({
  client,
  data,
  userId,
  now,
}: {
  client: Client;
  data: FantasyData;
  userId: string;
  now: string;
}) {
  const seasonId = data.season?.id ?? '';
  const query = useQuery({
    queryKey: ['reviews', seasonId],
    queryFn: async () => {
      const { data: rows, error } = await client
        .from('day_flags')
        .select('*, review_votes(voter_id, vote)')
        .eq('season_id', seasonId)
        .order('opened_at', { ascending: false });
      if (error) throw new Error(error.message);
      return rows.map((r): Review => ({
        id: r.id,
        userId: r.user_id,
        date: r.date,
        steps: r.steps,
        reasons: r.reasons as FlagReason[],
        note: r.note,
        closesAt: r.closes_at,
        outcome: r.outcome as Review['outcome'],
        votes: r.review_votes.map((v) => ({
          voterId: v.voter_id,
          vote: v.vote as 'void' | 'stand',
        })),
      }));
    },
    enabled: seasonId !== '',
    refetchInterval: 30_000,
  });
  if (!data.season) return <EmptyState message="No season yet." />;
  if (!query.data) {
    return query.isError ? <EmptyState message="Could not load reviews." /> : <Skeleton />;
  }
  const post = async (path: string, body: unknown) => {
    await apiPost(client, path, body);
    await query.refetch();
  };
  return (
    <ReviewsView
      data={data}
      reviews={query.data}
      userId={userId}
      now={now}
      onVote={(id, vote) => post('review/vote', { day_id: id, vote })}
      onNote={(id, text) => post('day/note', { day_id: id, text })}
    />
  );
}
