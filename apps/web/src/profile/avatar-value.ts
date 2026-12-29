/** users.avatar_url holds "emoji:🦊", a photo URL, or nothing (initials). */
export function avatarProps(value: string | null): { emoji?: string; photoUrl?: string } {
  if (!value) return {};
  return value.startsWith('emoji:') ? { emoji: value.slice(6) } : { photoUrl: value };
}
