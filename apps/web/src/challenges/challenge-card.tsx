import { Crown, Flag, Heart, Target, TrendingUp, Trophy, Users } from 'lucide-react';
import { Link } from 'react-router';
import { daysLeft, KIND_NAMES, ordinal, type Challenge } from './model.ts';

const ICONS = {
  race: Flag,
  king_of_the_hill: Crown,
  consolation: Trophy,
  first_to_x: Target,
  personal_best: TrendingUp,
  team_battle: Users,
  survival: Heart,
};

export function ChallengeCard({
  challenge,
  userId,
  today,
}: {
  challenge: Challenge;
  userId: string;
  today: string;
}) {
  const Icon = ICONS[challenge.type];
  const mine = challenge.entries.find((e) => e.userId === userId);
  const players = challenge.entries.filter((e) => e.status === 'accepted').length;
  return (
    <Link
      to={`/challenges/${challenge.id}`}
      className="rounded-card bg-surface shadow-card flex min-h-11 items-center gap-3 p-4"
    >
      <Icon aria-hidden size={24} className="text-accent-text shrink-0" />
      <span className="flex-1">
        <span className="text-headline block">{KIND_NAMES[challenge.type]}</span>
        <span className="text-footnote text-text-2">
          {players} {players === 1 ? 'player' : 'players'} · {daysLeft(challenge, today)}
        </span>
      </span>
      <span className="text-callout font-semibold">
        {mine?.status === 'invited'
          ? 'Invited'
          : mine?.rank && today > challenge.startDate
            ? ordinal(mine.rank)
            : ''}
      </span>
    </Link>
  );
}
