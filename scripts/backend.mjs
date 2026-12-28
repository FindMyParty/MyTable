// Local backend (Supabase in Docker) helpers shared by the root scripts.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');
// How a container reaches ports published on this machine.
const HOST_FROM_CONTAINER = process.platform === 'linux' ? '172.17.0.1' : 'host.docker.internal';
const EXCLUDED = 'realtime,imgproxy,logflare,vector,supavisor';

export const TEST_USER = { email: 'mestre@mytable.local', password: 'mytable123' };

export const log = (msg) => console.log(`\x1b[33m▸\x1b[0m ${msg}`);
export function fail(msg) {
  console.error(`\x1b[31m✖ ${msg}\x1b[0m`);
  process.exit(1);
}

export function run(command, { quiet = false, allowFailure = false } = {}) {
  const result = spawnSync(command, { cwd: root, shell: true, encoding: 'utf-8', stdio: quiet ? 'pipe' : 'inherit' });
  if (result.status !== 0 && !allowFailure) {
    if (quiet) console.error(result.stdout, result.stderr);
    fail(`Falhou: ${command}`);
  }
  return result;
}

export function checkRequirements() {
  if (Number(process.versions.node.split('.')[0]) < 22) fail(`Node 22 ou superior é necessário (atual: ${process.version}).`);
  if (run('docker info', { quiet: true, allowFailure: true }).status !== 0) {
    fail('O Docker não está respondendo. Abra o Docker Desktop, espere iniciar e tente de novo.');
  }
}

function status() {
  const result = run('npx supabase status -o json', { quiet: true, allowFailure: true });
  const start = result.stdout.indexOf('{');
  if (result.status !== 0 || start < 0) return null;
  try {
    const values = JSON.parse(result.stdout.slice(start, result.stdout.lastIndexOf('}') + 1));
    return values.API_URL && values.STORAGE_S3_URL ? values : null;
  } catch {
    return null;
  }
}

function writeIfChanged(file, content) {
  const full = path.join(root, file);
  if (fs.existsSync(full) && fs.readFileSync(full, 'utf-8') === content) return false;
  fs.writeFileSync(full, content);
  return true;
}

// The functions read this file when their container starts.
const functionsEnv = (keyId, secret) => writeIfChanged('supabase/functions/.env', [
  '# Gerado por npm run setup — só para o ambiente local.',
  // Same port as the public one: it is part of what gets signed.
  `S3_ENDPOINT=http://${HOST_FROM_CONTAINER}:54321/storage/v1/s3`,
  'S3_PUBLIC_ENDPOINT=http://127.0.0.1:54321/storage/v1/s3',
  'S3_BUCKET=mytable-assets',
  'S3_REGION=local',
  `S3_ACCESS_KEY_ID=${keyId}`,
  `S3_SECRET_ACCESS_KEY=${secret}`,
  'SITE_ORIGINS=http://localhost:5174',
  '',
].join('\n'));

const start = () => run(`npx supabase start -x ${EXCLUDED}`, { quiet: true });

// Starts the backend if needed and makes the local config match it.
export async function ensureBackend({ testUser = true } = {}) {
  let info = status();
  if (!info) {
    log('Iniciando o backend local (na primeira vez baixa imagens do Docker, pode demorar)…');
    // Public defaults every local Supabase ships with; checked below.
    functionsEnv('625729a08b95bf1b7ff351a663f3a23c', '850181e4652dd023b7a98c58ae0d2d34bd487ee0cc3254aed6eda37307425907');
    start();
    info = status() ?? fail('O backend local não respondeu. Rode "npx supabase status" para ver detalhes.');
  }
  if (functionsEnv(info.S3_PROTOCOL_ACCESS_KEY_ID, info.S3_PROTOCOL_ACCESS_KEY_SECRET)) {
    log('Aplicando a configuração das funções…');
    run('npx supabase stop', { quiet: true });
    start();
  }
  // Own values (e.g. Google login keys) can be added to .env.development.local.
  writeIfChanged('apps/web/.env.local', [
    '# Gerado por npm run setup — aponta para o backend local.',
    `VITE_SUPABASE_URL=${info.API_URL}`,
    `VITE_SUPABASE_KEY=${info.PUBLISHABLE_KEY}`,
    `VITE_ASSETS_ORIGIN=${new URL(info.STORAGE_S3_URL).origin}`,
    '',
  ].join('\n'));
  if (testUser) await ensureTestUser(info);
  return info;
}

async function ensureTestUser({ API_URL, SECRET_KEY }) {
  const res = await fetch(`${API_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: SECRET_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ ...TEST_USER, email_confirm: true }),
  });
  if (!res.ok && res.status !== 422) fail(`Não foi possível criar o usuário de teste: ${await res.text()}`);
}
