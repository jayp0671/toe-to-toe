import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeleteAccount } from './delete-account.tsx';

describe('DeleteAccount', () => {
  it('needs DELETE typed before it deletes', () => {
    const onDelete = vi.fn(async () => undefined);
    render(<DeleteAccount onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Delete my account' });
    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), {
      target: { value: 'delete' },
    });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Type DELETE to confirm'), {
      target: { value: 'DELETE' },
    });
    fireEvent.click(confirm);
    expect(onDelete).toHaveBeenCalledOnce();
  });
});
