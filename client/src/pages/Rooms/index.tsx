import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Building2, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { createRoom, deleteRoom, listRooms, updateRoom } from '@client/src/api/rooms';
import { errorMessage } from '@client/src/api/http';
import { CanRole } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import type { MachineRoom } from '@shared/api.interface';
import type { RoomMaintenancePayload } from '../form-payloads';
import RoomsFormDialog from './RoomsFormDialog';

export default function RoomsPage() {
  const { t } = useTranslation(['ui', 'common']);
  const { field } = useLocalizedField();
  const [rooms, setRooms] = useState<MachineRoom[]>([]);
  const [editing, setEditing] = useState<MachineRoom | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = () => { setLoading(true); setLoadError(null); return listRooms().then(setRooms).catch(setLoadError).finally(() => setLoading(false)); };
  useEffect(() => { void load(); }, []);
  const save = async ({ mode, payload }: RoomMaintenancePayload) => { if (mode === 'update' && editing) await updateRoom(editing.id, payload); else if (mode === 'create') await createRoom(payload); await load(); };
  const toggle = async (room: MachineRoom) => { try { await updateRoom(room.id, { enabled: !room.enabled }); await load(); } catch (toggleError) { toast.error(errorMessage(toggleError)); } };
  const remove = async (room: MachineRoom) => { const name = field(room.name, room.nameTh); if (!confirm(t('roomDeleteConfirm', { name }))) return; try { await deleteRoom(room.id); await load(); } catch (deleteError) { toast.error(errorMessage(deleteError)); } };
  return <div><header className="page-head"><div><div className="eyebrow">{t('roomEyebrow')}</div><h1 className="page-title">{t('roomTitle')}</h1><p className="page-desc">{t('roomDescription')}</p></div><CanRole roles={['admin']} fallback={null}><button className="btn btn-primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} />{t('roomCreate')}</button></CanRole></header>{loading ? <div className="panel empty"><span className="spinner" />{t('loading', { ns: 'common' })}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div> : rooms.length ? <div className="data-list">{rooms.map((room) => <article className="panel data-card" key={room.id}><div className={`status-line ${room.enabled ? 'green' : 'amber'}`} /><div className="card-main"><div className="card-tags"><span className={`badge ${room.enabled ? 'badge-green' : 'badge-gray'}`}>{t(room.enabled ? 'roomRunning' : 'roomStopped')}</span><span className="badge badge-blue">{room.code}</span></div><div className="card-title card-title-spaced">{field(room.name, room.nameTh)}</div><div className="card-sub">{field(room.address, room.addressTh, t('roomNoAddress'))} · {t('roomOwner', { name: field(room.ownerName, room.ownerNameTh, t('notSpecified', { ns: 'common' })) })}</div>{room.lat || room.lng ? <div className="card-meta"><span>{t('roomCoordinate', { lat: room.lat || '-', lng: room.lng || '-' })}</span></div> : null}</div><CanRole roles={['admin']} fallback={null}><div className="actions"><button className="btn btn-ghost btn-sm" onClick={() => void toggle(room)}><Power size={14} />{t(room.enabled ? 'disable' : 'enable', { ns: 'common' })}</button><button className="btn btn-ghost btn-sm" onClick={() => { setEditing(room); setOpen(true); }}><Pencil size={14} />{t('edit', { ns: 'common' })}</button><button className="btn btn-danger btn-sm" onClick={() => void remove(room)}><Trash2 size={14} />{t('delete', { ns: 'common' })}</button></div></CanRole></article>)}</div> : <div className="panel empty"><div className="empty-icon"><Building2 size={23} /></div><div className="empty-title">{t('roomEmptyTitle')}</div><p>{t('roomEmptyDescription')}</p></div>}<RoomsFormDialog open={open} initial={editing} onOpenChange={setOpen} onSubmit={save} /></div>;
}
