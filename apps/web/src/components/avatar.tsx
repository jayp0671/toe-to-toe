const SIZES = { 24: 'size-6 text-xs', 32: 'size-8 text-sm', 48: 'size-12', 72: 'size-18 text-2xl' };
const PLAYER_COLORS = 10;

interface Props {
  name: string;
  emoji?: string;
  photoUrl?: string;
  /** 0–9, assigned at crew join. */
  color?: number;
  size?: keyof typeof SIZES;
  former?: boolean;
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase() ?? '')
    .join('');

export function Avatar({ name, emoji, photoUrl, color = 0, size = 32, former }: Props) {
  return (
    <span
      role="img"
      aria-label={former ? `${name}, former player` : name}
      style={former ? undefined : { background: `var(--player-${color % PLAYER_COLORS})` }}
      className={`text-on-accent inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${SIZES[size]} ${former ? 'bg-tie grayscale' : ''}`}
    >
      {photoUrl ? (
        <img src={photoUrl} alt="" className="size-full object-cover" />
      ) : (
        (emoji ?? initials(name))
      )}
    </span>
  );
}
