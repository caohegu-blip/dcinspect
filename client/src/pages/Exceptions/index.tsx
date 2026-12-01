import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Clock3, Send, Wrench, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { acceptException, dispatchException, handleException, listExceptions } from '@client/src/api/exceptions';
import { errorMessage, listLocalUsers, type LocalProfile } from '@client/src/api/http';
import { CanRole, useAuth } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { Modal } from '@client/src/components/Modal';
import PhotoCapture from '@client/src/components/inspection/PhotoCapture';
import PhotoImg from '@client/src/components/inspection/PhotoImg';
import { formatDateTime } from '@client/src/utils/format-locale';
import type { ExceptionOrder, ExceptionStatus } from '@shared/api.interface';

const tabs: Array<'all' | ExceptionStatus> = ['all', 'open', 'processing', 'checking', 'closed'];
const statusKey: Record<ExceptionStatus, string> = { open: 'statusExceptionOpen', processing: 'statusExceptionProcessing', checking: 'statusExceptionChecking', closed: 'statusExceptionClosed' };
const statusTone: Record<ExceptionStatus, string> = { open: 'badge-red', processing: 'badge-amber', checking: 'badge-blue', closed: 'badge-green' };
type Action = 'dispatch' | 'handle' | 'accept' | null;

export default function ExceptionsPage() {
  const { user } = useAuth();
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [tab, setTab] = useState<'all' | ExceptionStatus>('all');
  const [orders, setOrders] = useState<ExceptionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action>(null);
  const [current, setCurrent] = useState<ExceptionOrder | null>(null);
  const [users, setUsers] = useState<LocalProfile[]>([]);
  const [handlerId, setHandlerId] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = () => { setLoading(true); return listExceptions(tab === 'all' ? undefined : tab).then(setOrders).catch((loadError) => toast.error(errorMessage(loadError))).finally(() => setLoading(false)); };
  useEffect(() => { void load(); }, [tab]);
  const open = (next: Exclude<Action, null>, order: ExceptionOrder) => { setCurrent(order); setAction(next); setHandlerId(order.handlerId ?? ''); setNote(''); setPhotos([]); setAccepted(true); setError(''); if (next === 'dispatch') void listLocalUsers().then(setUsers).catch(() => setUsers([])); };
  const close = () => { if (!busy) { setAction(null); setCurrent(null); } };
  async function saveAction() {
    if (!current || !action) return;
    setBusy(true); setError('');
    try {
      if (action === 'dispatch') {
        const handler = users.find((item) => item.id === handlerId);
        if (!handler) throw new Error(t('exceptionSelectHandler'));
        await dispatchException(current.id, { handlerId: handler.id, handlerName: handler.name, handlerNameTh: handler.nameTh ?? undefined });
      } else if (action === 'handle') {
        if (!note.trim()) throw new Error(t('exceptionHandleNoteRequired'));
        await handleException(current.id, { handleNote: note.trim(), handlePhotos: photos });
      } else {
        if (!accepted && !note.trim()) throw new Error(t('exceptionRejectNoteRequired'));
        await acceptException(current.id, { accepted, acceptNote: note.trim() || undefined });
      }
      toast.success(t(action === 'dispatch' ? 'exceptionDispatchSuccess' : action === 'handle' ? 'exceptionHandleSuccess' : accepted ? 'exceptionCloseSuccess' : 'exceptionRejectSuccess'));
      close(); await load();
    } catch (actionError) { setError(errorMessage(actionError)); }
    finally { setBusy(false); }
  }
  const actionTitle = action === 'dispatch' ? t('exceptionDispatchTitle') : action === 'handle' ? t('exceptionHandleTitle') : t('exceptionAcceptTitle');
  return <div><header className="page-head"><div><div className="eyebrow">{t('exceptionEyebrow')}</div><h1 className="page-title">{t('exceptionTitle')}</h1><p className="page-desc">{t('exceptionDescription')}</p></div></header><section className="panel toolbar"><div className="tabs">{tabs.map((value) => <button key={value} className={`tab ${tab === value ? 'active' : ''}`} onClick={() => setTab(value)}>{value === 'all' ? t('exceptionAll') : t(statusKey[value], { ns: 'common' })}</button>)}</div></section>{loading ? <div className="panel empty"><span className="spinner" />{t('exceptionLoading')}</div> : orders.length ? <div className="data-list">{orders.map((order) => {
    const urgent = order.level === 'urgent';
    const roomName = field(order.roomName, order.roomNameTh, t('exceptionUnknownRoom'));
    const itemName = field(order.itemName, order.itemNameTh, t('exceptionUnknownItem'));
    return <article className="panel data-card" key={order.id}><div className={`status-line ${urgent ? 'red' : order.level === 'important' ? 'amber' : ''}`} /><div className="card-main"><div className="card-tags"><span className={`badge ${statusTone[order.status]}`}>{t(statusKey[order.status], { ns: 'common' })}</span><span className={`badge ${urgent ? 'badge-red' : order.level === 'important' ? 'badge-amber' : 'badge-gray'}`}>{t(order.level === 'urgent' ? 'levelUrgent' : order.level === 'important' ? 'levelImportant' : 'levelNormal', { ns: 'common' })}</span><span className="card-sub">{order.orderNo}</span></div><div className="card-title card-title-spaced">{roomName} · {itemName}</div><div className="card-sub break-words">{order.description}</div><div className="card-meta"><span><AlertTriangle size={13} className="inline-icon" />{t('exceptionReporter', { name: field(order.reporterName, order.reporterNameTh) })}</span><span><Clock3 size={13} className="inline-icon" />{formatDateTime(order.createdAt, language)}</span>{order.handlerName ? <span><Wrench size={13} className="inline-icon" />{t('exceptionHandler', { name: field(order.handlerName, order.handlerNameTh) })}</span> : null}{order.acceptorName ? <span><CheckCircle2 size={13} className="inline-icon" />{t('exceptionAcceptor', { name: field(order.acceptorName, order.acceptorNameTh) })}</span> : null}</div>{order.handleNote ? <div className="record-note break-words">{t('exceptionHandleRecord', { note: order.handleNote })}</div> : null}{order.acceptNote ? <div className="record-note break-words">{t('exceptionAcceptRecord', { note: order.acceptNote })}</div> : null}{order.photos.length || order.handlePhotos.length ? <div className="photo-row">{[...order.photos, ...order.handlePhotos].map((url, index) => <PhotoImg key={url + index} url={url} alt={t('exceptionPhotoAlt')} className="photo-thumb" />)}</div> : null}</div><div className="card-action">{order.status === 'open' ? <CanRole roles={['admin']}><button className="btn btn-primary btn-sm" onClick={() => open('dispatch', order)}><Send size={14} />{t('exceptionDispatchAction')}</button></CanRole> : order.status === 'processing' ? <CanRole roles={['inspector', 'admin']}><button className="btn btn-primary btn-sm" onClick={() => open('handle', order)}><Wrench size={14} />{t('exceptionHandleAction')}</button></CanRole> : order.status === 'checking' ? <CanRole roles={['admin']}><button className="btn btn-primary btn-sm" onClick={() => open('accept', order)}><CheckCircle2 size={14} />{t('exceptionAcceptAction')}</button></CanRole> : <span className="badge badge-green">{t('exceptionDone')}</span>}</div></article>;
  })}</div> : <div className="panel empty"><div className="empty-icon"><CheckCircle2 size={22} /></div><div className="empty-title">{t('exceptionEmptyTitle')}</div><p>{t('exceptionEmptyDescription')}</p></div>}
    <Modal open={Boolean(action)} title={actionTitle} busy={busy} onClose={close}>{current ? <><p className="modal-desc">{field(current.roomName, current.roomNameTh)} · {field(current.itemName, current.itemNameTh)}<br />{current.description}</p>{action === 'dispatch' ? <div className="field"><label>{t('exceptionHandlerLabel')}</label><select className="select" value={handlerId} onChange={(event) => setHandlerId(event.target.value)}><option value="">{t('exceptionHandlerPlaceholder')}</option>{users.map((item) => <option key={item.id} value={item.id}>{field(item.name, item.nameTh)} ({item.employeeId})</option>)}</select></div> : null}{action === 'handle' ? <><div className="field"><label>{t('exceptionHandleNoteLabel')}</label><textarea className="textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('exceptionHandleNotePlaceholder')} /></div><div className="field modal-field-spaced"><label>{t('exceptionHandlePhotos')}</label><PhotoCapture roomName={field(current.roomName, current.roomNameTh, '')} inspectorName={field(user?.name, user?.nameTh, '')} photos={photos} onChange={setPhotos} /></div></> : null}{action === 'accept' ? <><div className="decision-row"><button className={`choice ok ${accepted ? 'selected' : ''}`} onClick={() => setAccepted(true)}>{t('exceptionAcceptPass')}</button><button className={`choice bad ${!accepted ? 'selected' : ''}`} onClick={() => setAccepted(false)}>{t('exceptionAcceptReject')}</button></div><div className="field modal-field-spaced"><label>{t('exceptionAcceptNote')}{!accepted ? ' *' : ''}</label><textarea className="textarea" value={note} onChange={(event) => setNote(event.target.value)} /></div></> : null}{error ? <div className="form-error modal-error">{error}</div> : null}<div className="modal-actions"><button className="btn btn-ghost" disabled={busy} onClick={close}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busy} onClick={() => void saveAction()}>{busy ? t('submitting', { ns: 'common' }) : t('confirmSubmit', { ns: 'common' })}</button></div></> : null}</Modal>
  </div>;
}
