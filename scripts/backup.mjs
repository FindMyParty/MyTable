// npm run db:backup               copies production (accounts, worlds, files) to backups/
// npm run db:restore -- <folder>  loads a backup into a NEW, empty project
//
// Add `-- --local` to use the local backend instead (that is how to try it).
// Production addresses and keys come from .env.backup (see docs/PUBLICAR.md).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AwsClient } from 'aws4fetch';
import { checkRequirements, ensureBackend, fail, log, root } from './backend.mjs';

const args = process.argv.slice(2);
const local = args.includes('--local');
const restoring = args[0] === 'restore';
const folder = args.slice(1).find((a) => !a.startsWith('--'));
const FILES = path.join(root, 'backups', local ? 'files-local' : 'files');
const CLI = path.join(root, 'node_modules/supabase/dist/supabase.js');

async function target() {
  checkRequirements();
  if (local) {
    const info = await ensureBackend({ testUser: false });
    return {
      SUPABASE_DB_URL: info.DB_URL, S3_ENDPOINT: info.STORAGE_S3_URL, S3_BUCKET: 'mytable-assets', S3_REGION: 'local',
      S3_ACCESS_KEY_ID: info.S3_PROTOCOL_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY: info.S3_PROTOCOL_ACCESS_KEY_SECRET,
    };
  }
  const file = path.join(root, '.env.backup');
  if (!fs.existsSync(file)) fail('Falta o arquivo .env.backup. Veja "Backup" em docs/PUBLICAR.md.');
  process.loadEnvFile(file);
  for (const name of ['SUPABASE_DB_URL', 'S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
    if (!process.env[name]) fail(`${name} não está definida em .env.backup.`);
  }
  return process.env;
}

function storage(env) {
  const base = `${env.S3_ENDPOINT.replace(/\/$/, '')}/${env.S3_BUCKET}`;
  const client = new AwsClient({
    accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, region: env.S3_REGION || 'auto', service: 's3',
  });
  const request = async (url, init) => {
    const res = await client.fetch(url, init);
    if (!res.ok) throw new Error(`O armazenamento respondeu ${res.status} em ${new URL(url).pathname}`);
    return res;
  };
  const decode = (s) => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  return {
    async list() {
      const found = new Map(); // key → size
      let token = '';
      do {
        const query = new URLSearchParams({ 'list-type': '2', ...(token && { 'continuation-token': token }) });
        const xml = await (await request(`${base}?${query}`)).text();
        for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
          found.set(decode(/<Key>([\s\S]*?)<\/Key>/.exec(item)[1]), Number(/<Size>(\d+)<\/Size>/.exec(item)[1]));
        }
        token = decode(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1] ?? '');
      } while (token);
      return found;
    },
    get: async (key) => Buffer.from(await (await request(`${base}/${key}`)).arrayBuffer()),
    put: (key, body) => request(`${base}/${key}`, { method: 'PUT', body }),
  };
}

async function inParallel(items, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

const KEY = /^[\w-]+(\/[\w%.-]+)*$/;
const fileOf = (key) => {
  const full = path.resolve(FILES, key);
  if (!KEY.test(key) || !full.startsWith(FILES + path.sep)) throw new Error(`Nome de arquivo inesperado: ${key}`);
  return full;
};

async function backup() {
  const env = await target();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const dir = path.join(root, 'backups', local ? `${stamp}-local` : stamp);
  fs.mkdirSync(dir, { recursive: true });

  log('Copiando o banco…');
  const sql = path.join(dir, 'data.sql');
  const dump = spawnSync(process.execPath, [
    CLI, 'db', 'dump', '--data-only', '--use-copy', '--schema', 'auth,public', `--remote=${env.SUPABASE_DB_URL}`, '--file', sql,
  ], { cwd: root, encoding: 'utf-8' });
  if (dump.status !== 0 || !fs.existsSync(sql) || !fs.statSync(sql).size) {
    fail(`Não foi possível copiar o banco.\n${dump.stderr.replaceAll(env.SUPABASE_DB_URL, '<endereço do banco>')}`);
  }

  log('Copiando arquivos novos…');
  const store = storage(env);
  const all = await store.list();
  // Files never change once stored, so only the missing ones are downloaded.
  const missing = [...all].filter(([key, size]) => fs.statSync(fileOf(key), { throwIfNoEntry: false })?.size !== size);
  await inParallel(missing, async ([key]) => {
    const file = fileOf(key);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.part`, await store.get(key));
    fs.renameSync(`${file}.part`, file);
  });
  fs.writeFileSync(path.join(dir, 'files.json'), JSON.stringify([...all.keys()], null, 1));
  log(`Backup em ${path.relative(root, dir)} — ${all.size} arquivos, ${missing.length} novos.`);
  log('Ele contém contas e dados de todos os usuários: guarde em lugar seguro.');
}

async function restore() {
  if (!folder) fail('Diga qual backup: npm run db:restore -- backups/<data>');
  const dir = path.resolve(root, folder);
  const sql = fs.readFileSync(path.join(dir, 'data.sql'));
  const keys = JSON.parse(fs.readFileSync(path.join(dir, 'files.json'), 'utf-8'));
  const env = await target();
  // In the container network "localhost" is the container itself.
  const url = local ? 'postgresql://postgres:postgres@127.0.0.1:5432/postgres' : env.SUPABASE_DB_URL;
  if (!local) await ensureBackend({ testUser: false }); // borrows its psql
  const psql = (sqlArgs, input) => spawnSync(
    'docker', ['exec', '-i', 'supabase_db_mytable', 'psql', url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', ...sqlArgs],
    { input, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 },
  );

  const users = psql(['-At', '-c', 'select count(*) from auth.users']);
  if (users.status !== 0) fail(`Não foi possível acessar o banco.\n${users.stderr}`);
  if (users.stdout.trim() !== '0') fail('O banco de destino já tem usuários. Restaure somente em um projeto novo e vazio.');

  log('Restaurando o banco…');
  const load = psql(['--single-transaction', '-f', '-'], sql);
  if (load.status !== 0) fail(`Nada foi restaurado.\n${load.stderr}`);

  log('Enviando arquivos…');
  const store = storage(env);
  const present = await store.list();
  await inParallel(keys.filter((k) => !present.has(k)), async (key) => store.put(key, fs.readFileSync(fileOf(key))));
  log(`Restaurado: ${keys.length} arquivos.`);
}

try {
  await (restoring ? restore() : backup());
} catch (e) {
  fail(e.message);
}
