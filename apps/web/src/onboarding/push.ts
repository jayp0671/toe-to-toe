import { apiPost } from '../lib/api.ts';
import type { Client } from '../lib/supabase.ts';

const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

/** Asks permission (call only from a button tap), then saves this device's subscription. */
export async function enablePush(client: Client): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted' || !vapidKey) return permission;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: vapidKey,
  });
  await apiPost(client, 'push/subscribe', { subscription: subscription.toJSON() });
  return permission;
}
