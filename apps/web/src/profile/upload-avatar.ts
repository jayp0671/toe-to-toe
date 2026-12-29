import type { Client } from '../lib/supabase.ts';

const SIZE = 512;

/** Center-crops to a 512 px square JPEG (well under the 1 MB limit) and returns its public URL. */
export async function uploadAvatar(client: Client, userId: string, file: File): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  canvas
    .getContext('2d')
    ?.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Could not read that photo.');
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const bucket = client.storage.from('avatars');
  const { error } = await bucket.upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error('Upload failed. Try again.');
  return bucket.getPublicUrl(path).data.publicUrl;
}
