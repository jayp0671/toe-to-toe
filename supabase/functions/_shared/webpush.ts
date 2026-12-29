/** Web Push with VAPID. Returns null until the three secrets are set (NEEDS_FROM_JAY.md). */
import type { PushSender } from './notify.ts';

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** The base64url key pair (`npx web-push generate-vapid-keys`) as the JWKs the library takes. */
export function vapidJwks(publicKey: string, privateKey: string) {
  const point = fromBase64Url(publicKey);
  const shared = {
    kty: 'EC',
    crv: 'P-256',
    x: toBase64Url(point.slice(1, 33)),
    y: toBase64Url(point.slice(33, 65)),
  };
  return {
    publicKey: { ...shared, key_ops: ['verify'], ext: true },
    privateKey: { ...shared, d: privateKey, key_ops: ['sign'], ext: true },
  };
}

export function senderFromEnv(): PushSender | null {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('VAPID_SUBJECT');
  if (!publicKey || !privateKey || !subject) return null;
  let server: Promise<import('@negrel/webpush').ApplicationServer> | undefined;
  return async (subscription, payload) => {
    const webpush = await import('@negrel/webpush');
    server ??= (async () =>
      webpush.ApplicationServer.new({
        contactInformation: subject,
        vapidKeys: await webpush.importVapidKeys(vapidJwks(publicKey, privateKey), {
          extractable: false,
        }),
      }))();
    try {
      await (await server).subscribe(subscription).pushTextMessage(JSON.stringify(payload), {});
      return 201;
    } catch (error) {
      if (error instanceof webpush.PushMessageError) return error.response.status;
      throw error;
    }
  };
}
