// npm run setup — everything a new machine needs to develop both apps.
import fs from 'node:fs';
import path from 'node:path';
import { TEST_USER, checkRequirements, ensureBackend, log, root, run } from './backend.mjs';

checkRequirements();
if (!fs.existsSync(path.join(root, 'node_modules/supabase'))) {
  log('Instalando dependências…');
  run('npm install --no-audit --no-fund');
}
const info = await ensureBackend();

console.log(`
\x1b[32m✔ Tudo pronto.\x1b[0m

  npm run dev:web        MyTable WEB em http://localhost:5174
  npm run dev:portable   MyTable Portable

  Usuário de teste:  ${TEST_USER.email} / ${TEST_USER.password}
  E-mails enviados:  ${info.MAILPIT_URL}
  Painel do banco:   ${info.STUDIO_URL}
`);
