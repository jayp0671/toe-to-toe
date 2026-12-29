import { profileSchema } from '@t2t/engine';
import { useMemo, useState, type FormEvent } from 'react';
import { Avatar } from '../components/avatar.tsx';
import { Button } from '../components/button.tsx';
import { Field, inputClass } from '../components/field.tsx';
import type { Profile } from '../auth/session.tsx';
import type { Client } from '../lib/supabase.ts';
import { browserZone, searchZones, zoneList } from '../lib/zones.ts';
import { avatarProps } from './avatar-value.ts';
import { uploadAvatar } from './upload-avatar.ts';

const EMOJI = ['👟', '🔥', '🦊', '🐢', '🐺', '🦅', '🐝', '🚀', '⚡', '😤', '👀', '👏'];

interface Props {
  client: Client;
  id: string;
  email: string;
  /** Editing when set, creating when not. */
  profile?: Profile;
  onSaved: () => unknown;
}

export function ProfileForm({ client, id, email, profile, onSaved }: Props) {
  const [name, setName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [zone, setZone] = useState(profile?.default_tz ?? browserZone());
  const [search, setSearch] = useState('');
  const [avatar, setAvatar] = useState(profile?.avatar_url ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const zones = useMemo(() => zoneList(zone), [zone]);
  // The picked zone always stays in the list, so the select never loses its value.
  const matches = searchZones(zones, search);
  const shown = matches.some((z) => z.zone === zone)
    ? matches
    : [...zones.filter((z) => z.zone === zone), ...matches];

  async function photo(file: File) {
    setBusy(true);
    try {
      setAvatar(await uploadAvatar(client, id, file));
      setErrors({});
    } catch (error) {
      setErrors({ avatar: error instanceof Error ? error.message : 'Upload failed.' });
    }
    setBusy(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const parsed = profileSchema.safeParse({ display_name: name, username, default_tz: zone });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setBusy(true);
    setErrors({});
    const row = { ...parsed.data, avatar_url: avatar };
    const users = client.from('users');
    const { error } = profile
      ? await users.update(row).eq('id', id)
      : await users.insert({ ...row, id, email });
    setBusy(false);
    if (error) {
      setErrors(
        error.code === '23505'
          ? { username: 'That username is taken.' }
          : { form: 'Could not save. Try again.' },
      );
      return;
    }
    setSaved(true);
    await onSaved();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <div className="flex justify-center">
        <Avatar name={name || '?'} size={72} {...avatarProps(avatar)} />
      </div>
      <fieldset className="flex flex-wrap justify-center gap-1">
        <legend className="text-footnote text-text-2">Avatar</legend>
        {EMOJI.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-pressed={avatar === `emoji:${emoji}`}
            aria-label={`Use ${emoji}`}
            onClick={() => setAvatar(`emoji:${emoji}`)}
            className="rounded-chip aria-pressed:bg-surface-2 size-11 text-2xl"
          >
            {emoji}
          </button>
        ))}
        <label className="text-callout flex min-h-11 items-center px-2 underline">
          Upload photo
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void photo(file);
            }}
          />
        </label>
      </fieldset>
      {errors['avatar'] && (
        <p role="alert" className="text-loss text-footnote">
          {errors['avatar']}
        </p>
      )}
      <Field
        label="Name"
        autoComplete="name"
        value={name}
        error={errors['display_name']}
        onChange={(event) => setName(event.target.value)}
      />
      <Field
        label="Username"
        autoCapitalize="none"
        autoCorrect="off"
        value={username}
        error={errors['username']}
        onChange={(event) => setUsername(event.target.value)}
      />
      <Field
        label="Search time zones"
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <label className="flex flex-col gap-1">
        <span className="text-footnote text-text-2">Home time zone</span>
        <select value={zone} onChange={(e) => setZone(e.target.value)} className={inputClass}>
          {shown.map((z) => (
            <option key={z.zone} value={z.zone}>
              {z.label}
            </option>
          ))}
        </select>
        {errors['default_tz'] && (
          <span role="alert" className="text-loss text-footnote">
            {errors['default_tz']}
          </span>
        )}
      </label>
      {errors['form'] && (
        <p role="alert" className="text-loss">
          {errors['form']}
        </p>
      )}
      {saved && (
        <p role="status" className="text-text-2">
          Saved
        </p>
      )}
      <Button type="submit" loading={busy}>
        Save profile
      </Button>
    </form>
  );
}
