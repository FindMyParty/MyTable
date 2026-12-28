import { Modal, ModalBody, ModalFoot } from './Modal';
import { notify, useNotice } from '../services';

// Shows whatever was passed to notify().
export function NoticeDialog() {
  const message = useNotice((s) => s.message);
  if (!message) return null;
  return (
    <Modal title="Aviso" onClose={() => notify('')} size="sm">
      <ModalBody>
        <p style={{ color: 'var(--crimson-lt)', lineHeight: 1.7 }}>{message}</p>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={() => notify('')}>Fechar</button>
      </ModalFoot>
    </Modal>
  );
}
