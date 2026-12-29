import { Settings } from 'lucide-react';
import { Link } from 'react-router';
import type { Client } from '../lib/supabase.ts';
import { useCommissionerData } from './commissioner-data.ts';

/** Shown to the commissioner only. */
export function SettingsGear({ client, profile }: { client: Client; profile: { id: string } }) {
  const query = useCommissionerData(client, profile.id);
  if (!query.data?.isCommissioner) return null;
  return (
    <Link
      to="/fantasy/settings"
      aria-label="Commissioner settings"
      className="flex size-11 items-center justify-center"
    >
      <Settings aria-hidden />
    </Link>
  );
}
