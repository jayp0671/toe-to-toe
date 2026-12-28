import { useState } from 'react';
import { Button } from '../components/button.tsx';
import { Sheet } from '../components/sheet.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { CreateCrewForm } from '../crew/create-crew-form.tsx';
import { useCrews } from '../crew/crew-data.ts';
import { JoinCrewForm } from '../crew/join-crew-form.tsx';
import type { Client } from '../lib/supabase.ts';
import { Frame } from './frame.tsx';
import { enablePush } from './push.ts';
import { SyncSetup } from './sync-setup.tsx';
import { useTodaySteps } from './use-first-sync.ts';

export type OnboardingStep = 'crew' | 'notifications' | 'sync' | 'automations' | 'verify' | 'done';

interface Props {
  client: Client;
  userId: string;
  step: Exclude<OnboardingStep, 'done'>;
  goTo: (step: OnboardingStep) => Promise<void>;
}

/** Steps 5–9 after sign-in and profile. Progress is saved per user, so every step resumes. */
export function Onboarding(props: Props) {
  if (props.step === 'crew') return <CrewStep {...props} />;
  if (props.step === 'notifications') return <NotificationsStep {...props} />;
  if (props.step === 'sync') return <SyncStep {...props} />;
  if (props.step === 'automations') return <AutomationsStep {...props} />;
  return <VerifyStep {...props} />;
}

function CrewStep({ client, userId, goTo }: Props) {
  const crews = useCrews(client, userId);
  // An invite link (/join/<code>) fills in the code.
  const code = /^\/join\/([^/]+)/.exec(window.location.pathname)?.[1] ?? '';
  const next = () => goTo('notifications');
  const crew = crews.data?.[0];
  return (
    <Frame step={5} title="Join your crew">
      {crews.isPending ? (
        <Skeleton />
      ) : crew ? (
        <>
          <p>You're in {crew.name}.</p>
          <p className="text-footnote text-text-2">
            Invite code <strong data-testid="invite-code">{crew.invite_code}</strong>
          </p>
          <Button onClick={() => void next()}>Continue</Button>
        </>
      ) : (
        <>
          <JoinCrewForm client={client} initialCode={code} onJoined={next} />
          <p className="text-text-2 text-center">or start one</p>
          <CreateCrewForm client={client} onCreated={() => crews.refetch()} />
        </>
      )}
    </Frame>
  );
}

function NotificationsStep({ client, goTo }: Props) {
  const [busy, setBusy] = useState(false);
  async function allow() {
    setBusy(true);
    try {
      await enablePush(client);
    } catch {
      // Not fatal: it can be turned on later in Settings.
    }
    await goTo('sync');
  }
  return (
    <Frame step={6} title="Notifications">
      <p>Get your matchup each morning, lead changes, and a reminder before your day locks.</p>
      <Button loading={busy} onClick={() => void allow()}>
        Allow notifications
      </Button>
      <Button variant="secondary" onClick={() => void goTo('sync')}>
        Not now
      </Button>
    </Frame>
  );
}

function SyncStep({ client, userId, goTo }: Props) {
  const synced = useTodaySteps(client, userId).data != null;
  return (
    <Frame step={7} title="Sync setup">
      <SyncSetup client={client} userId={userId} />
      <Button disabled={!synced} onClick={() => void goTo('automations')}>
        Continue
      </Button>
    </Frame>
  );
}

// The short version of shortcut/AUTOMATIONS.md.
const AUTOMATION_STEPS = [
  'Open Shortcuts and tap Automation.',
  'Tap +, then App.',
  'Choose 2 or 3 apps you open often, like Instagram or Messages. Keep only "Is Opened" ticked.',
  'Choose Run Immediately and turn Notify When Run off.',
  'Tap Next, pick Toe to Toe Sync, then Done.',
  'In Settings → Apps → Shortcuts → Advanced, turn on Allow Sharing Large Amounts of Data.',
];

function AutomationsStep({ goTo }: Props) {
  return (
    <Frame step={8} title="Sync by itself">
      <p>Your steps update whenever you open an app you already use.</p>
      <ol className="flex flex-col gap-2">
        {AUTOMATION_STEPS.map((text, i) => (
          <li key={text} className="rounded-card bg-surface p-4">
            {i + 1}. {text}
          </li>
        ))}
      </ol>
      <Button onClick={() => void goTo('verify')}>I set it up</Button>
      <Button variant="secondary" onClick={() => void goTo('verify')}>
        Later
      </Button>
    </Frame>
  );
}

function VerifyStep({ client, userId, goTo }: Props) {
  const steps = useTodaySteps(client, userId).data;
  const [help, setHelp] = useState(false);
  return (
    <Frame step={9} title="Check your steps">
      <p>
        We counted {steps == null ? '…' : steps.toLocaleString('en-US')} steps today. Does Health
        say about the same?
      </p>
      <Button onClick={() => void goTo('done')}>Yes</Button>
      <Button variant="secondary" onClick={() => setHelp(true)}>
        No
      </Button>
      <Sheet open={help} title="Numbers don't match?" onClose={() => setHelp(false)}>
        <ul className="list-disc py-3 pl-5">
          <li>Run the Shortcut again, then wait a few seconds.</li>
          <li>In Health, check that Shortcuts may read steps, flights and distance.</li>
          <li>Steps typed into Health by hand don't count.</li>
          <li>Still off? Screenshot both and send them to Jay.</li>
        </ul>
        <Button variant="secondary" onClick={() => void goTo('done')}>
          Finish anyway
        </Button>
      </Sheet>
    </Frame>
  );
}
