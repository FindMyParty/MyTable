import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal, ModalBody, ModalFoot, notify, useStore } from '@mytable/core';
import { supabase, unwrap } from '../supabase.js';
import { saveNow } from '../storage/index.js';
import { buildSnapshot, listMaps, sameJson } from './snapshot.js';
import { ShareView } from './ShareView.jsx';

const MAX_PAYLOAD = 2_900_000; // the database refuses more than 3 MB
const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
const option = (e) => ({ id: e.id, name: e.name || e.title || 'Sem nome', hint: e.isVillain ? 'vilão' : '' });

const groupsOf = (entities) => [
  { key: 'maps', label: 'Mapas', items: listMaps(entities).map(option) },
  { key: 'locations', label: 'Locais', items: entities.locations.map(option).sort(byName) },
  { key: 'npcs', label: 'NPCs', items: entities.npcs.map(option).sort(byName) },
  { key: 'players', label: 'PJs', items: entities.players.map(option).sort(byName) },
  { key: 'notes', label: 'Notas', items: entities.notes.map(option).sort(byName) },
  { key: 'lore', label: 'Lore', items: entities.loreEntries.map(option).sort(byName) },
].filter((g) => g.items.length);

function Group({ group, selected, onChange }) {
  const count = group.items.filter((i) => selected.has(i.id)).length;
  const all = count === group.items.length;
  const toggle = (id) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onChange([...next]);
  };
  return (
    <fieldset className="share-group">
      <legend>{group.label} <span className="share-subtitle">{count}/{group.items.length}</span></legend>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(all ? [] : group.items.map((i) => i.id))}>
        {all ? 'Nenhum' : 'Todos'}
      </button>
      <div className="share-options">
        {group.items.map((i) => (
          <label key={i.id}>
            <input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} />
            <span>{i.name}</span>
            {i.hint && <span className="badge share-hint">{i.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function LinkField({ link }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { notify('Não foi possível copiar. Selecione o endereço e copie manualmente.'); }
  };
  return (
    <div className="share-link">
      <input className="form-input" readOnly value={link} aria-label="Endereço do link" onFocus={(e) => e.target.select()} />
      <button className="btn btn-ghost btn-sm" onClick={copy}>{copied ? 'Copiado ✓' : 'Copiar'}</button>
    </div>
  );
}

export default function ShareModal({ onClose }) {
  const worldId = useStore((s) => s.activeWorldId);
  const [share, setShare] = useState(undefined); // undefined → loading, null → not published
  const [selection, setSelection] = useState({});
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');

  const entities = useMemo(() => useStore.getState().getWorldEntities(worldId), [worldId]);
  const groups = useMemo(() => groupsOf(entities), [entities]);
  const { payload, assetNames } = useMemo(() => buildSnapshot(entities, selection), [entities, selection]);
  const empty = groups.every((g) => !payload[g.key].length);
  const upToDate = !!share && sameJson(share.payload, payload);

  useEffect(() => {
    let cancelled = false;
    supabase.from('shares').select('token, payload, selection').eq('world_id', worldId).maybeSingle()
      .then(unwrap)
      .then((row) => { if (!cancelled) { setShare(row); setSelection(row?.selection || {}); } })
      .catch((e) => { if (!cancelled) setFailed(e.message); });
    return () => { cancelled = true; };
  }, [worldId]);

  const run = async (job) => {
    setBusy(true);
    try { await job(); } catch (e) { notify(e.message); } finally { setBusy(false); }
  };

  const publish = () => run(async () => {
    if (JSON.stringify(payload).length > MAX_PAYLOAD) throw new Error('Há texto demais para um link só. Desmarque alguns itens.');
    if (!(await saveNow())) throw new Error('Há alterações do mundo que ainda não foram salvas. Tente de novo em instantes.');
    // Forget ids of what no longer exists.
    const kept = Object.fromEntries(groups.map((g) => [g.key, g.items.map((i) => i.id).filter((id) => selection[g.key]?.includes(id))]));
    setShare(unwrap(await supabase.from('shares')
      .upsert({ world_id: worldId, payload, asset_names: assetNames, selection: kept }, { onConflict: 'world_id' })
      .select('token, payload, selection').single()));
  });

  const revoke = () => run(async () => {
    if (!confirm('O link vai parar de funcionar para todos. Se publicar de novo, o endereço será outro. Continuar?')) return;
    unwrap(await supabase.from('shares').delete().eq('world_id', worldId));
    setShare(null);
  });

  if (preview) {
    return createPortal(
      <div className="share-preview">
        <ShareView
          data={payload}
          headerExtra={<button className="btn btn-primary btn-sm" onClick={() => setPreview(false)}>Fechar prévia</button>}
        />
      </div>,
      document.body,
    );
  }

  return (
    <Modal title="Link para jogadores" onClose={onClose} size="lg">
      <ModalBody>
        <p className="auth-text">
          Quem tiver o link vê só o que você marcar aqui, sem precisar de conta. <strong>Nunca são publicados</strong>:
          notas do mestre, status do plot, pontos de interesse, combates, e personalidade, tags e marca de vilão dos NPCs.
        </p>
        {failed && <p className="auth-error">{failed}</p>}
        {share === undefined && !failed && <p className="auth-text">Carregando…</p>}
        {share && (
          <>
            <LinkField link={`${window.location.origin}/s/${share.token}`} />
            <p className="share-status" role="status">
              {upToDate ? '✓ Os jogadores já veem esta versão.' : '● Há mudanças que os jogadores ainda não veem. Clique em "Atualizar link".'}
            </p>
          </>
        )}
        {share !== undefined && groups.map((g) => (
          <Group
            key={g.key} group={g} selected={new Set(selection[g.key])}
            onChange={(ids) => setSelection((s) => ({ ...s, [g.key]: ids }))}
          />
        ))}
        {share !== undefined && !groups.length && <p className="auth-text">Este mundo ainda não tem nada para mostrar.</p>}
      </ModalBody>
      <ModalFoot>
        {share && <button className="btn btn-danger" disabled={busy} onClick={revoke}>Desativar link</button>}
        <button className="btn btn-ghost" disabled={empty} onClick={() => setPreview(true)}>Ver prévia</button>
        <button className="btn btn-primary" disabled={busy || share === undefined || empty || upToDate} onClick={publish}>
          {busy ? 'Aguarde…' : share ? 'Atualizar link' : 'Publicar link'}
        </button>
      </ModalFoot>
    </Modal>
  );
}
