import { useEffect, useState } from 'react';
import { getAssets, notify } from '../services';
import { Modal } from '../components/Modal';
import { extFromName, mimeFromName } from '../schema';

// ---------------------------------------------------------------------------
// How the UI deals with files. Entities hold an opaque reference; only the
// asset backend (services.js) knows whether it is a data URL or a cloud file.
// ---------------------------------------------------------------------------

// '' while the file is still being fetched, or when it can't be.
export function useAssetUrl(ref) {
  const [resolved, setResolved] = useState({ ref: null, url: '' });
  const immediate = ref ? getAssets().peekUrl(ref) : '';

  useEffect(() => {
    if (!ref || immediate) return undefined;
    let cancelled = false;
    getAssets().getUrl(ref)
      .then((url) => { if (!cancelled) setResolved({ ref, url }); })
      .catch((e) => console.error('[MyTable] Failed to load file:', e));
    return () => { cancelled = true; };
  }, [ref, immediate]);

  if (immediate || !ref) return immediate || '';
  return resolved.ref === ref ? resolved.url : '';
}

export function AssetImage({ assetRef, alt = '', style, ...rest }) {
  const url = useAssetUrl(assetRef);
  if (!url) return <span style={{ ...style, display: 'inline-block' }} />;
  return <img src={url} alt={alt} style={style} decoding="async" {...rest} />;
}

// onChange handler for <input type="file">: stores the chosen file(s) and
// calls onStored(ref, file) for each.
export function fileInputHandler(kind, onStored) {
  return async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    for (const file of files) await storeFile(file, kind, onStored);
  };
}

export async function storeFile(file, kind, onStored) {
  try {
    onStored(await getAssets().put(file, kind), file);
  } catch (e) {
    console.error('[MyTable] Failed to store file:', e);
    notify(`Não foi possível usar "${file.name}". ${e.message || ''}`);
  }
}

// ── Attachments ─────────────────────────────────────────────────────────────

const RASTER = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp']);
const mimeOf = (att) => att.mime || mimeFromName(att.name);
export const isImageAttachment = (att) => mimeOf(att).startsWith('image/');

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function Lightbox({ attachment, onClose }) {
  return (
    <Modal title={attachment.name} onClose={onClose} size="xl">
      <div className="modal-body" style={{ textAlign: 'center' }}>
        <AssetImage assetRef={attachment.dataUrl} alt={attachment.name} style={{ maxWidth: '100%', maxHeight: '75vh' }} />
      </div>
    </Modal>
  );
}

// Wraps an attachment thumbnail. Images open in place; everything else is
// downloaded, never opened as a page: an HTML or SVG file coming from an
// imported world would otherwise run scripts with access to the user's data.
export function AttachmentLink({ attachment, children, style }) {
  const [open, setOpen] = useState(false);

  const handleClick = async () => {
    if (RASTER.has(extFromName(attachment.name)) || /^image\/(?!svg)/.test(mimeOf(attachment))) {
      setOpen(true);
      return;
    }
    try {
      saveBlob(await getAssets().getBlob(attachment.dataUrl), attachment.name || 'anexo');
    } catch (e) {
      notify(`Não foi possível baixar "${attachment.name}". ${e.message || ''}`);
    }
  };

  return (
    <>
      <button type="button" className="attachment-link" title={attachment.name} style={style} onClick={handleClick}>
        {children}
      </button>
      {open && <Lightbox attachment={attachment} onClose={() => setOpen(false)} />}
    </>
  );
}

export function AttachmentGrid({ attachments }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
      {attachments.map((att) => (
        <AttachmentLink
          key={att.id}
          attachment={att}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', width: 84, textDecoration: 'none' }}
        >
          {isImageAttachment(att) ? (
            <AssetImage assetRef={att.dataUrl} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }} />
          ) : (
            <div style={{
              width: 84, height: 84, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '2rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--bg-dark)',
            }}>📄</div>
          )}
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', maxWidth: 84, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {att.name}
          </span>
        </AttachmentLink>
      ))}
    </div>
  );
}
