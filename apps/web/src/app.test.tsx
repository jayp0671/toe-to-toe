import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './app-routes.tsx';

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

describe('app shell', () => {
  it('has five tabs and navigates between them', () => {
    at('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Home',
      'Fantasy',
      'Challenges',
      'Journey',
      'Crew',
    ]);
    fireEvent.click(screen.getByRole('link', { name: 'Crew' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Crew' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Crew' }).getAttribute('aria-current')).toBe('page');
  });

  it('opens the profile from the avatar button', () => {
    at('/');
    fireEvent.click(screen.getByRole('link', { name: 'Open profile' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeTruthy();
  });

  it('shows the offline banner while offline', () => {
    at('/');
    expect(screen.queryByText(/^Offline/)).toBeNull();
    fireEvent(window, new Event('offline'));
    expect(screen.getByText('Offline: showing saved data')).toBeTruthy();
    fireEvent(window, new Event('online'));
    expect(screen.queryByText(/^Offline/)).toBeNull();
  });

  it('has a component gallery', async () => {
    at('/dev/components');
    expect(await screen.findByRole('heading', { level: 1, name: 'Components' })).toBeTruthy();
  });
});
