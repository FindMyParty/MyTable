import { handle, HttpError } from '../_shared/http.ts';
import { admin, requireUser } from '../_shared/supabase.ts';
import { removeAssets } from '../_shared/storage.ts';

// Erases everything a user has. Files go first: once the user is gone their
// records cascade away and nothing would know which files to delete.
handle(async (req, body) => {
  const owner = await requireUser(req);
  if (body.confirm !== true) throw new HttpError(400, 'invalid', 'Confirmação ausente.');
  for (;;) {
    const { data, error } = await admin.from('assets').select('world_id, name').eq('owner_id', owner).limit(500);
    if (error) throw error;
    if (!data.length) break;
    await removeAssets(owner, data);
  }
  const { error } = await admin.auth.admin.deleteUser(owner);
  if (error) throw error;
  return {};
});
