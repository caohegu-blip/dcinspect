import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Clock3, Send, Wrench, AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { acceptException, dispatchException, handleException, listExceptions, reassignException } from '@client/src/api/exceptions';
import { errorMessage, listLocalUsers, localizedError, type LocalProfile } from '@client/src/api/http';
import { CanRole, useAuth } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { Modal } from '@client/src/components/Modal';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';
import PhotoCapture from '@client/src/components/inspection/PhotoCapture';
import PhotoGallery from '@client/src/components/inspection/PhotoGallery';
import { formatDateTime } from '@client/src/utils/format-locale';
import type { ExceptionOrder, ExceptionStatus } from '@shared/api.interface';

const tabs: Array<'all' | ExceptionStatus> = ['all', 'open', 'processing', 'checking', 'closed'];
const statusKey: Record<ExceptionStatus, string> = { open: 'statusExceptionOpen', processing: 'statusExceptionProcessing', checking: 'statusExceptionChecking', closed: 'statusExceptionClosed' };
const statusTone: Record<ExceptionStatus, string> = { open: 'badge-red', processing: 'badge-amber', checking: 'badge-blue', closed: 'badge-green' };
type Action = 'dispatch' | 'reassign' | 'handle' | 'accept' | null;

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
  const [activePeople, setActivePeople] = useState<LocalProfile[]>([]);
  const [personnelLoaded, setPersonnelLoaded] = useState(false);
  const [handlerId, setHandlerId] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [accepted, setAccepted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = () => { setLoading(true); setLoadError(null); return listExceptions(tab === 'all' ? undefined : tab).then(setOrders).catch((requestError) => setLoadError(requestError)).finally(() => setLoading(false)); };
  useEffect(() => { void load(); }, [tab]);
  useEffect(() => { if (user?.role === 'admin') { setPersonnelLoaded(false); void listLocalUsers().then((people) => { setActivePeople(people); setPersonnelLoaded(true); }).catch(() => setPersonnelLoaded(false)); } }, [user?.role, tab]);
  const open = (next: Exclude<Action, null>, order: ExceptionOrder) => { setCurrent(order); setAction(next); setHandlerId(next === 'reassign' ? '' : order.handlerId ?? ''); setNote(''); setPhotos([]); setUsers([]); setAccepted(true); setError(null); if (next === 'dispatch' || next === 'reassign') void listLocalUsers().then(setUsers).catch(setError); };
  const close = () => { if (!busy) { setAction(null); setCurrent(null); } };
  async function saveAction() {
    if (!current || !action) return;
    setBusy(true); setError(null);
    try {
      if (action === 'dispatch') {
        const handler = users.find((item) => item.id === handlerId);
        if (!handler) { setError(localizedError('exceptionSelectHandler', 'ui')); return; }
        await dispatchException(current.id, { handlerId: handler.id, handlerName: handler.name, handlerNameTh: handler.nameTh ?? undefined });
      } else if (action === 'reassign') {
        if (!users.some((item) => item.id === handlerId)) { setError(localizedError('exceptionSelectHandler', 'ui')); return; }
        await reassignException(current.id, handlerId);
      } else if (action === 'handle') {
        if (!note.trim()) { setError(localizedError('exceptionHandleNoteRequired', 'ui')); return; }
        await handleException(current.id, { handleNote: note.trim(), handlePhotos: photos });
      } else {
        if (!accepted && !note.trim()) { setError(localizedError('exceptionRejectNoteRequired', 'ui')); return; }
        await acceptException(current.id, { accepted, acceptNote: note.trim() || undefined });
      }
      toast.success(t(action === 'dispatch' ? 'exceptionDispatchSuccess' : action === 'reassign' ? 'exceptionReassignSuccess' : action === 'handle' ? 'exceptionHandleSuccess' : accepted ? 'exceptionCloseSuccess' : 'exceptionRejectSuccess'));
      setAction(null); setCurrent(null); await load();
    } catch (actionError) { setError(actionError); }
    finally { setBusy(false); }
  }
  const actionTitle = action === 'dispatch' ? t('exceptionDispatchTitle') : action === 'reassign' ? t('exceptionReassign') : action === 'handle' ? t('exceptionHandleTitle') : t('exceptionAcceptTitle');
  return <div><header className="page-head"><div><div className="eyebrow">{t('exceptionEyebrow')}</div><h1 className="page-title">{t('exceptionTitle')}</h1><p className="page-desc">{t('exceptionDescription')}</p></div></header><section className="panel toolbar"><div className="tabs">{tabs.map((value) => <button key={value} className={`tab ${tab === value ? 'active' : ''}`} onClick={() => setTab(value)}>{value === 'all' ? t('exceptionAll') : t(statusKey[value], { ns: 'common' })}</button>)}</div></section>{loading ? <div className="panel empty"><span className="spinner" />{t('exceptionLoading')}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div> : orders.length ? <div className="data-list">{orders.map((order) => {
    const urgent = order.level === 'urgent';
    const roomName = field(order.roomName, order.roomNameTh, t('exceptionUnknownRoom'));
    const itemName = field(order.itemName, order.itemNameTh, t('exceptionUnknownItem'));
    return <article className="panel data-card" key={order.id}><div className={`status-line ${urgent ? 'red' : order.level === 'important' ? 'amber' : ''}`} /><div className="card-main"><div className="card-tags"><span className={`badge ${statusTone[order.status]}`}>{t(statusKey[order.status], { ns: 'common' })}</span>{user?.role === 'admin' && personnelLoaded && order.status === 'processing' && !activePeople.some((person) => person.id === order.handlerId) ? <span className="badge badge-red">{t('exceptionNeedsReassign')}</span> : null}<span className={`badge ${urgent ? 'badge-red' : order.level === 'important' ? 'badge-amber' : 'badge-gray'}`}>{t(order.level === 'urgent' ? 'levelUrgent' : order.level === 'important' ? 'levelImportant' : 'levelNormal', { ns: 'common' })}</span><span className="card-sub">{order.orderNo}</span></div><div className="card-title card-title-spaced">{roomName} · {itemName}</div><div className="card-sub break-words">{order.description}</div><div className="card-meta"><span><AlertTriangle size={13} className="inline-icon" />{t('exceptionReporter', { name: field(order.reporterName, order.reporterNameTh) })}</span><span><Clock3 size={13} className="inline-icon" />{formatDateTime(order.createdAt, language)}</span>{order.handlerName ? <span><Wrench size={13} className="inline-icon" />{t('exceptionHandler', { name: field(order.handlerName, order.handlerNameTh) })}</span> : null}{order.acceptorName ? <span><CheckCircle2 size={13} className="inline-icon" />{t('exceptionAcceptor', { name: field(order.acceptorName, order.acceptorNameTh) })}</span> : null}</div>{order.handleNote ? <div className="record-note break-words">{t('exceptionHandleRecord', { note: order.handleNote })}</div> : null}{order.acceptNote ? <div className="record-note break-words">{t('exceptionAcceptRecord', { note: order.acceptNote })}</div> : null}{order.photos.length ? <PhotoGallery photos={order.photos} label={t('exceptionPhotoAlt')} /> : null}{order.handlePhotos.length ? <PhotoGallery photos={order.handlePhotos} label={t('exceptionHandlePhotos')} /> : null}</div><div className="card-action">{order.status === 'open' ? <CanRole roles={['admin']}><button className="btn btn-primary btn-sm" onClick={() => open('dispatch', order)}><Send size={14} />{t('exceptionDispatchAction')}</button></CanRole> : order.status === 'processing' ? <div className="assignment-actions">{order.handlerId === user?.id ? <button className="btn btn-primary btn-sm" onClick={() => open('handle', order)}><Wrench size={14} />{t('exceptionHandleAction')}</button> : null}{user?.role === 'admin' ? <button className="btn btn-soft btn-sm" onClick={() => open('reassign', order)}><RefreshCw size={14} />{t('exceptionReassign')}</button> : null}</div> : order.status === 'checking' ? <CanRole roles={['admin']}><button className="btn btn-primary btn-sm" onClick={() => open('accept', order)}><CheckCircle2 size={14} />{t('exceptionAcceptAction')}</button></CanRole> : <span className="badge badge-green">{t('exceptionDone')}</span>}</div></article>;
  })}</div> : <div className="panel empty"><div className="empty-icon"><CheckCircle2 size={22} /></div><div className="empty-title">{t('exceptionEmptyTitle')}</div><p>{t('exceptionEmptyDescription')}</p></div>}
    <Modal open={Boolean(action)} title={actionTitle} busy={busy} onClose={close}>{current ? <><p className="modal-desc">{field(current.roomName, current.roomNameTh)} · {field(current.itemName, current.itemNameTh)}<br />{current.description}</p>{action === 'dispatch' || action === 'reassign' ? <div className="field"><label>{t('exceptionHandlerLabel')}</label><select className="select" value={handlerId} onChange={(event) => setHandlerId(event.target.value)}><option value="">{t('exceptionHandlerPlaceholder')}</option>{users.map((item) => <option key={item.id} value={item.id}>{field(item.name, item.nameTh)} ({item.employeeId})</option>)}</select></div> : null}{action === 'handle' ? <><div className="field"><label>{t('exceptionHandleNoteLabel')}</label><textarea className="textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('exceptionHandleNotePlaceholder')} /></div><div className="field modal-field-spaced"><label>{t('exceptionHandlePhotos')}</label><PhotoCapture roomName={field(current.roomName, current.roomNameTh, '')} inspectorName={field(user?.name, user?.nameTh, '')} photos={photos} onChange={setPhotos} /></div></> : null}{action === 'accept' ? <><div className="decision-row"><button className={`choice ok ${accepted ? 'selected' : ''}`} onClick={() => setAccepted(true)}>{t('exceptionAcceptPass')}</button><button className={`choice bad ${!accepted ? 'selected' : ''}`} onClick={() => setAccepted(false)}>{t('exceptionAcceptReject')}</button></div><div className="field modal-field-spaced"><label>{t('exceptionAcceptNote')}{!accepted ? ' *' : ''}</label><textarea className="textarea" value={note} onChange={(event) => setNote(event.target.value)} /></div></> : null}{action === 'dispatch' || action === 'reassign' ? <LanguageSwitcher /> : null}{error ? <div className="form-error modal-error">
{errorMessage(error)}</div> : null}<div className="modal-actions"><button className="btn btn-ghost" disabled={busy} onClick={close}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busy} onClick={() => void saveAction()}>{busy ? t('submitting', { ns: 'common' }) : t('confirmSubmit', { ns: 'common' })}</button></div></> : null}</Modal>
  </div>;
}
