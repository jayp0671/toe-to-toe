import { formatPoints, MODIFIER_INFO } from '@t2t/engine';
import { Link } from 'react-router';
import { Avatar } from '../components/avatar.tsx';
import { Card } from '../components/card.tsx';
import { StatusPill } from '../components/status-pill.tsx';
import { syncChipState } from '../components/sync-chip.tsx';
import { avatarProps } from '../profile/avatar-value.ts';
import type { FantasyData } from './fantasy-data.ts';
import { playerOf, type Matchup } from './model.ts';

const LABELS = { live: 'Live', finalizing: 'Finalizing', review: 'Review', final: 'Final' };
const points = (value: number | null) => (value === null ? '–' : formatPoints(value));

interface Props {
  data: FantasyData;
  view: Matchup;
  now: string;
  caption: string;
}

export function ScoreCard({ data, view, now, caption }: Props) {
  const them = playerOf(data, view.them);
  const total = Math.max(0, view.mine ?? 0) + Math.max(0, view.theirs ?? 0);
  const share = total > 0 ? Math.round((Math.max(0, view.mine ?? 0) / total) * 100) : 50;
  const modifier = data.modifiers[view.game.date];
  const label = `${LABELS[view.status]}. You ${points(view.mine)}, ${them.name} ${points(view.theirs)}. ${view.helper}.`;

  return (
    <Card caption={caption} action={<StatusPill status={view.status} />}>
      {modifier && <p className="text-modifier text-footnote">{MODIFIER_INFO[modifier].name}</p>}
      <Link to={`/fantasy/game/${view.game.id}`} aria-label={label} className="block">
        <div className="grid grid-cols-2 gap-3">
          {([view.me, view.them] as const).map((id, i) => {
            const player = playerOf(data, id);
            return (
              <div key={id} className="flex flex-col items-center gap-1">
                <Avatar
                  name={player.name}
                  color={player.color}
                  size={48}
                  former={player.former}
                  {...avatarProps(player.avatarUrl)}
                />
                <span className="max-w-full truncate">{i === 0 ? 'You' : player.name}</span>
                <span className={`text-title ${i === 0 ? 'text-you' : 'text-opponent'}`}>
                  {points(i === 0 ? view.mine : view.theirs)}
                </span>
                <span className="text-footnote text-text-2">
                  {syncChipState(data.syncedAt[id] ?? null, now).label}
                </span>
              </div>
            );
          })}
        </div>
        <div aria-hidden className="bg-opponent mt-3 h-2 overflow-hidden rounded-full">
          <div className="bg-you h-full" style={{ width: `${share}%` }} />
        </div>
        <p className="mt-2 text-center">{view.helper}</p>
      </Link>
    </Card>
  );
}
