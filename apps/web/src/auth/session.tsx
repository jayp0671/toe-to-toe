import type { Session } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/button.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { supabase, type Client } from '../lib/supabase.ts';
import { ProfileForm } from '../profile/profile-form.tsx';
import { SignInScreen } from './sign-in-screen.tsx';

export interface Profile {
  id: string;
  display_name: string;
  username: string;
  avatar_url: string | null;
  default_tz: string;
}

interface Me {
  client: Client;
  email: string;
  profile: Profile;
  reload: () => Promise<unknown>;
}

const MeContext = createContext<Me | null>(null);

/** The signed-in player. Null outside AuthGate (component tests, the /dev pages). */
export const useMe = () => useContext(MeContext);

/** Shows sign-in, then profile setup, then the app. */
export function AuthGate({ children }: { children: ReactNode }) {
  if (!supabase) return <p role="alert">This build has no Supabase settings.</p>;
  return <SignedOutGate client={supabase}>{children}</SignedOutGate>;
}

function SignedOutGate({ client, children }: { client: Client; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();

  useEffect(() => {
    // Fires once with the stored session (INITIAL_SESSION), then on every change.
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, [client]);

  if (session === undefined) return <Skeleton />;
  if (!session) return <SignInScreen client={client} />;
  return (
    <ProfileGate client={client} id={session.user.id} email={session.user.email ?? ''}>
      {children}
    </ProfileGate>
  );
}

interface GateProps {
  client: Client;
  id: string;
  email: string;
  children: ReactNode;
}

function ProfileGate({ client, id, email, children }: GateProps) {
  const query = useQuery({
    queryKey: ['profile', id],
    queryFn: async () => {
      const { data, error } = await client
        .from('users')
        .select('id, display_name, username, avatar_url, default_tz')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });

  if (query.isPending) return <Skeleton />;
  if (query.isError) {
    return (
      <EmptyState
        message="Could not load your profile."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  }
  if (!query.data) {
    return (
      <main className="pt-safe px-safe mx-auto flex max-w-[480px] flex-col gap-3 p-4">
        <h1 className="text-title">Set up your profile</h1>
        <ProfileForm client={client} id={id} email={email} onSaved={() => query.refetch()} />
        <Button variant="secondary" onClick={() => void client.auth.signOut()}>
          Sign out
        </Button>
      </main>
    );
  }
  return (
    <MeContext.Provider value={{ client, email, profile: query.data, reload: query.refetch }}>
      {children}
    </MeContext.Provider>
  );
}
