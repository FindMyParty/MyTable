// npm run dev:web — backend (if not up yet) + dev server.
import { checkRequirements, ensureBackend, run } from './backend.mjs';

checkRequirements();
await ensureBackend();
run('npm run dev -w @mytable/web', { allowFailure: true });
