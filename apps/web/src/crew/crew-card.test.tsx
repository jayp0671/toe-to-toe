import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { CrewCard } from './crew-card.tsx';

const member = (id: string, name: string, commissioner: boolean) => ({
  id,
  name,
  commissioner,
  avatar_url: null,
  color: 0,
  steps: 0,
  record: null,
  last_sync_at: null,
});
const crew = {
  id: 'c',
  name: 'Toes',
  invite_code: 'ABCD2345',
  members: [member('1', 'Jay', true), member('2', 'Priya', false)],
};

describe('CrewCard', () => {
  it('lists members with last synced and leaves only after confirming', () => {
    const onLeave = vi.fn(async () => undefined);
    render(
      <MemoryRouter>
        <CrewCard crew={crew} userId="2" onLeave={onLeave} />
      </MemoryRouter>,
    );
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows[0]).toContain('Jay · Commissioner0 steps today · Never synced');
    expect(rows[1]).toContain('Priya (you)0 steps today · Never synced');
    fireEvent.click(screen.getByRole('button', { name: 'Leave crew' }));
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, leave' }));
    expect(onLeave).toHaveBeenCalledWith('c');
  });
});
