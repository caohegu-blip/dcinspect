import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Native modal: browser supplies focus trapping, Escape and focus restoration. */
export function Modal({ open, title, onClose, children, busy = false }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = ref.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  return <dialog ref={ref} className="native-modal" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="modal-heading"><h2 id={titleId}>{title}</h2>
      <button type="button" className="btn btn-ghost btn-sm" aria-label="关闭窗口" disabled={busy} onClick={onClose}><X size={18} /></button>
    </div>{open ? children : null}
  </dialog>;
}
