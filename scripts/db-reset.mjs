// npm run db:reset — rebuilds the LOCAL database from the migrations.
import { checkRequirements, ensureBackend, log, run } from './backend.mjs';

checkRequirements();
await ensureBackend();
run('npx supabase db reset --local', { quiet: true });
await ensureBackend(); // recreates the test user
log('Banco local recriado.');
