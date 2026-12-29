import { describe, expect, it, vi } from 'vitest';
import source from '../public/push-sw.js?raw';

type Handler = (event: unknown) => void;

function load() {
  const handlers: Record<string, Handler> = {};
  const self = {
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    location: { origin: 'https://app.test' },
    registration: { showNotification: vi.fn(() => Promise.resolve()) },
    clients: {
      matchAll: vi.fn(() => Promise.resolve([])),
      openWindow: vi.fn(() => Promise.resolve()),
    },
  };
  new Function('self', source)(self);
  const fire = async (type: string, event: object) => {
    let done: Promise<unknown> = Promise.resolve();
    handlers[type]?.({ ...event, waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  return { self, fire };
}

describe('push service worker', () => {
  it('shows the notification with its url', async () => {
    const { self, fire } = load();
    await fire('push', { data: { json: () => ({ title: 'T', body: 'B', url: '/fantasy' }) } });
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      'T',
      expect.objectContaining({ body: 'B', data: { url: '/fantasy' } }),
    );
  });

  it('opens the screen on tap, and never another site', async () => {
    const { self, fire } = load();
    const tap = (url: string) =>
      fire('notificationclick', { notification: { close: () => undefined, data: { url } } });
    await tap('/fantasy/games/g1');
    expect(self.clients.openWindow).toHaveBeenLastCalledWith('https://app.test/fantasy/games/g1');
    await tap('https://evil.test/x');
    expect(self.clients.openWindow).toHaveBeenLastCalledWith('https://app.test');
  });
});
