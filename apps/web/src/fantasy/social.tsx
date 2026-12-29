import { COMMENT_MAX, REACTION_EMOJI } from '@t2t/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { Field } from '../components/field.tsx';
import { ApiError, apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';
import type { FantasyData, Game } from './fantasy-data.ts';
import { playerOf } from './model.ts';

export interface Comment {
  id: string;
  userId: string;
  kind: 'reaction' | 'text';
  body: string;
}

interface ViewProps {
  comments: Comment[];
  userId: string;
  nameOf: (id: string) => string;
  onReact: (emoji: string) => void;
  onSay: (text: string) => Promise<void>;
  onDelete: (id: string) => void;
}

/** The reactions and one-line trash talk on a game card (§7.4). React escapes every line. */
export function SocialView({ comments, userId, nameOf, onReact, onSay, onDelete }: ViewProps) {
  const [text, setText] = useState('');
  const lines = comments.filter((c) => c.kind === 'text');
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    await onSay(text.trim());
    setText('');
  };
  return (
    <Card title="Reactions">
      <div className="flex flex-wrap gap-2">
        {REACTION_EMOJI.map((emoji) => {
          const from = comments.filter((c) => c.kind === 'reaction' && c.body === emoji);
          const mine = from.find((c) => c.userId === userId);
          return (
            <button
              key={emoji}
              type="button"
              aria-pressed={!!mine}
              aria-label={`${emoji} ${from.length}`}
              onClick={() => (mine ? onDelete(mine.id) : onReact(emoji))}
              className="bg-surface-2 aria-pressed:outline-accent-text flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-3 aria-pressed:outline-2"
            >
              {emoji}
              {from.length > 0 && <span className="text-footnote">{from.length}</span>}
            </button>
          );
        })}
      </div>
      {lines.length > 0 && (
        <ul aria-label="Trash talk" className="mt-3 flex flex-col gap-1">
          {lines.map((line) => (
            <li key={line.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words">
                <b>{nameOf(line.userId)}</b> {line.body}
              </span>
              {line.userId === userId && (
                <button
                  type="button"
                  onClick={() => onDelete(line.id)}
                  className="text-text-2 min-h-11 min-w-11"
                >
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => void send(event)} className="mt-3 flex flex-col gap-2">
        <Field
          label="Trash talk"
          value={text}
          maxLength={COMMENT_MAX}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Post
        </Button>
      </form>
    </Card>
  );
}

export function Social({
  client,
  data,
  game,
  userId,
}: {
  client: Client;
  data: FantasyData;
  game: Game;
  userId: string;
}) {
  const queries = useQueryClient();
  const [notice, setNotice] = useState<string>();
  const query = useQuery({
    queryKey: ['comments', game.id],
    queryFn: async () => {
      const { data: rows, error } = await client
        .from('comments')
        .select('id, user_id, kind, body')
        .eq('game_id', game.id)
        .order('created_at');
      if (error) throw new Error(error.message);
      return rows.map((r): Comment => ({
        id: r.id,
        userId: r.user_id,
        kind: r.kind as Comment['kind'],
        body: r.body,
      }));
    },
  });
  useEffect(() => {
    const channel = client
      .channel(`comments-${game.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, () => {
        void queries.invalidateQueries({ queryKey: ['comments', game.id] });
      })
      .subscribe();
    return () => void client.removeChannel(channel);
  }, [client, queries, game.id]);

  const run = async (action: () => Promise<unknown>) => {
    setNotice(undefined);
    try {
      await action();
      await query.refetch();
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'Could not do that. Try again.');
      throw error;
    }
  };
  const quietly = (action: () => Promise<unknown>) => void run(action).catch(() => undefined);
  const nameOf = (id: string) => (id === userId ? 'You' : playerOf(data, id).name);
  const mine = game.a === userId || game.b === userId;
  const other = game.a === userId ? game.b : game.a;

  return (
    <>
      <SocialView
        comments={query.data ?? []}
        userId={userId}
        nameOf={nameOf}
        onReact={(emoji) => quietly(() => apiPost(client, 'react', { game_id: game.id, emoji }))}
        onSay={(text) => run(() => apiPost(client, 'react', { game_id: game.id, text }))}
        onDelete={(id) =>
          quietly(async () => {
            const { error } = await client.from('comments').delete().eq('id', id);
            if (error) throw new Error(error.message);
          })
        }
      />
      {mine && !playerOf(data, other).former && (
        <Button
          variant="secondary"
          onClick={() =>
            quietly(async () => {
              await apiPost(client, 'nudge', { to: other });
              setNotice(`Nudged ${playerOf(data, other).name}.`);
            })
          }
        >
          Nudge {playerOf(data, other).name}
        </Button>
      )}
      {notice && (
        <p role="status" className="text-footnote text-text-2 text-center">
          {notice}
        </p>
      )}
    </>
  );
}
