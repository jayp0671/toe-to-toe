import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreSignIn } from './pre-sign-in.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const open = () =>
  render(
    <PreSignIn signedIn={false}>
      <p>sign in here</p>
    </PreSignIn>,
  );

describe('PreSignIn', () => {
  it('stops at the install gate in a browser tab', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(screen.getByRole('heading', { name: 'Add to Home Screen' })).toBeTruthy();
    expect(screen.queryByText('sign in here')).toBeNull();
  });

  it('goes on to sign-in when opened from the Home Screen', () => {
    vi.stubGlobal('navigator', { standalone: true });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(screen.getByText('sign in here')).toBeTruthy();
  });
});
