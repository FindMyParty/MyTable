import { AwsClient } from 'npm:aws4fetch@1.0.20';
import { admin } from './supabase.ts';

// ---------------------------------------------------------------------------
// Object storage over the S3 protocol: Cloudflare R2 in production, Supabase
// Storage on a developer machine. Nothing here is specific to either.
//   S3_ENDPOINT         as reached from this function
//   S3_PUBLIC_ENDPOINT  as reached from the browser (defaults to the above)
// ---------------------------------------------------------------------------
const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
};

const internal = env('S3_ENDPOINT').replace(/\/$/, '');
const external = (Deno.env.get('S3_PUBLIC_ENDPOINT') || internal).replace(/\/$/, '');
const bucket = env('S3_BUCKET');

const client = new AwsClient({
  accessKeyId: env('S3_ACCESS_KEY_ID'),
  secretAccessKey: env('S3_SECRET_ACCESS_KEY'),
  region: Deno.env.get('S3_REGION') || 'auto',
  service: 's3',
  retries: 2,
});

export const objectKey = (owner: string, world: string, name: string) =>
  `${owner}/${encodeURIComponent(world)}/${name}`;

export async function presign(method: 'GET' | 'PUT', key: string, seconds: number, headers: Record<string, string> = {}) {
  const url = `${external}/${bucket}/${key}?X-Amz-Expires=${seconds}`;
  const signed = await client.sign(url, { method, headers, aws: { signQuery: true, allHeaders: true } });
  return signed.url;
}

// null when the object does not exist.
export async function objectSize(key: string): Promise<number | null> {
  const res = await client.fetch(`${internal}/${bucket}/${key}`, { method: 'HEAD' });
  await res.body?.cancel();
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HEAD ${key}: ${res.status}`);
  return Number(res.headers.get('content-length'));
}

export async function deleteObject(key: string) {
  const res = await client.fetch(`${internal}/${bucket}/${key}`, { method: 'DELETE' });
  await res.body?.cancel();
  if (!res.ok && res.status !== 404) throw new Error(`DELETE ${key}: ${res.status}`);
}

type Asset = { world_id: string; name: string };

// Object first, record second: if this stops halfway the record remains and
// the next attempt finishes the job.
export async function removeAssets(owner: string, assets: Asset[]) {
  const queue = [...assets];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let a = queue.shift(); a; a = queue.shift()) {
      await deleteObject(objectKey(owner, a.world_id, a.name));
      const { error } = await admin.from('assets').delete()
        .eq('owner_id', owner).eq('world_id', a.world_id).eq('name', a.name);
      if (error) throw error;
    }
  }));
}
