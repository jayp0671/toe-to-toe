import { Share, SquarePlus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../components/button.tsx';
import { Frame } from './frame.tsx';
import { isStandalone } from './install.ts';

const WELCOMED = 't2t.welcomed';

/** Welcome, then the install gate. Stops there until opened from the Home Screen. */
export function PreSignIn({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const [welcomed, setWelcomed] = useState(
    () => signedIn || localStorage.getItem(WELCOMED) === '1',
  );

  if (!welcomed) {
    return (
      <Frame step={1} title="Toe to Toe">
        <img src="/icons/icon.svg" alt="" className="mx-auto size-32" />
        <p className="text-center">Daily step battles with your crew.</p>
        <Button
          onClick={() => {
            localStorage.setItem(WELCOMED, '1');
            setWelcomed(true);
          }}
        >
          Get started
        </Button>
      </Frame>
    );
  }
  if (!isStandalone()) {
    return (
      <Frame step={2} title="Add to Home Screen">
        <ol className="flex flex-col gap-4">
          <li className="rounded-card bg-surface flex items-center gap-3 p-4">
            <Share aria-hidden /> In Safari, tap Share.
          </li>
          <li className="rounded-card bg-surface flex items-center gap-3 p-4">
            <SquarePlus aria-hidden /> Tap Add to Home Screen, then Add.
          </li>
        </ol>
        <p className="text-text-2">Then open Toe to Toe from its new icon.</p>
      </Frame>
    );
  }
  return children;
}
