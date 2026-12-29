// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SocialView, type Comment } from './social.tsx';

const comments: Comment[] = [
  { id: 'r', userId: 'me', kind: 'reaction', body: '🔥' },
  { id: 't', userId: 'ben', kind: 'text', body: '<img src=x onerror=alert(1)>' },
];

describe('SocialView (§7.4)', () => {
  it('escapes HTML, toggles my reaction and only deletes my own lines', () => {
    const onDelete = vi.fn();
    const onReact = vi.fn();
    render(
      <SocialView
        comments={comments}
        userId="me"
        nameOf={(id) => id}
        onReact={onReact}
        onSay={() => Promise.resolve()}
        onDelete={onDelete}
      />,
    );
    expect(screen.getByText('<img src=x onerror=alert(1)>', { exact: false })).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '🔥 1' }));
    expect(onDelete).toHaveBeenCalledWith('r');
    fireEvent.click(screen.getByRole('button', { name: '👏 0' }));
    expect(onReact).toHaveBeenCalledWith('👏');
  });
});
