import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@client/src/components/Modal';
import { errorMessage, listLocalUsers, localizedError, type LocalProfile } from '@client/src/api/http';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { bilingualPriorityClass } from '@client/src/utils/format-locale';
import { buildRoomCreatePayload, buildRoomUpdatePayload, type RoomMaintenancePayload } from '../form-payloads';
import type { MachineRoom } from '@shared/api.interface';

export default function RoomsFormDialog({ open, initial, onOpenChange, onSubmit }: { open: boolean; initial: MachineRoom | null; onOpenChange: (open: boolean) => void; onSubmit: (payload: RoomMaintenancePayload) => Promise<void> }) {
  const { t } = useTranslation(['ui', 'common', 'validation']);
  const { field, language } = useLocalizedField();
  const [users, setUsers] = useState<LocalProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [form, setForm] = useState({ code: '', name: '', nameTh: '', address: '', addressTh: '', lat: '', lng: '', ownerId: '' });
  useEffect(() => { if (open) { setForm({ code: initial?.code ?? '', name: initial?.name ?? '', nameTh: initial?.nameTh ?? '', address: initial?.address ?? '', addressTh: initial?.addressTh ?? '', lat: initial?.lat ?? '', lng: initial?.lng ?? '', ownerId: initial?.ownerId ?? '' }); setError(null); void listLocalUsers().then(setUsers).catch(() => setUsers([])); } }, [open, initial]);
  const update = (key: keyof typeof form, value: string) => setForm((old) => ({ ...old, [key]: value }));
  async function save() {
    if (!form.name.trim() || (!initial && !form.nameTh.trim()) || !form.code.trim()) { setError(localizedError('roomRequired', 'validation')); return; }
    const owner = users.find((user) => user.id === form.ownerId);
    setBusy(true); setError(null);
    try {
      const value = { ...form, ownerId: owner?.id, ownerName: owner?.name, ownerNameTh: owner?.nameTh ?? undefined };
      const payload = buildRoomUpdatePayload(value);
      if (initial?.ownerId && form.ownerId === initial.ownerId && !owner) {
        delete payload.ownerId; delete payload.ownerName; delete payload.ownerNameTh;
      }
      await onSubmit(initial
        ? { mode: 'update', payload }
        : { mode: 'create', payload: buildRoomCreatePayload(value) });
      onOpenChange(false);
    } catch (saveError) { setError(saveError); }
    finally { setBusy(false); }
  }
  const historicalFallback = Boolean(initial && !initial.nameTh?.trim());
  return <Modal open={open} title={initial ? t('roomEditTitle') : t('roomCreateTitle')} busy={busy} onClose={() => onOpenChange(false)}><div className={`bilingual-form ${bilingualPriorityClass(language)}`}><div className="field bilingual-field zh-field"><label>{t('roomNameZh')}</label><input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} /></div><div className="field bilingual-field th-field"><label>{t('roomNameTh')}</label><input className="input" value={form.nameTh} onChange={(event) => update('nameTh', event.target.value)} />{historicalFallback && !form.nameTh.trim() ? <small>{t('fallbackHint', { ns: 'common' })}</small> : null}</div><div className="field field-full"><label>{t('roomCode')}</label><input className="input" value={form.code} onChange={(event) => update('code', event.target.value)} /></div><div className="field bilingual-field zh-field"><label>{t('roomAddressZh')}</label><input className="input" value={form.address} onChange={(event) => update('address', event.target.value)} /></div><div className="field bilingual-field th-field"><label>{t('roomAddressTh')}</label><input className="input" value={form.addressTh} onChange={(event) => update('addressTh', event.target.value)} />{form.address.trim() && !form.addressTh.trim() ? <small>{t('fallbackHint', { ns: 'common' })}</small> : null}</div><div className="field"><label>{t('roomLatitude')}</label><input className="input" value={form.lat} onChange={(event) => update('lat', event.target.value)} /></div><div className="field"><label>{t('roomLongitude')}</label><input className="input" value={form.lng} onChange={(event) => update('lng', event.target.value)} /></div><div className="field field-full"><label>{t('roomOwnerLabel')}</label><select className="select" value={form.ownerId} onChange={(event) => update('ownerId', event.target.value)}><option value="">{t('roomOwnerNone')}</option>{initial?.ownerId && !users.some((person) => person.id === initial.ownerId) ? <option value={initial.ownerId} disabled>{field(initial.ownerName, initial.ownerNameTh)} · {t('planNeedsAssignee')}</option> : null}{users.map((user) => <option key={user.id} value={user.id}>{field(user.name, user.nameTh)} ({user.employeeId}) · {t(user.role === 'admin' ? 'roleAdmin' : 'roleInspector', { ns: 'common' })}</option>)}</select></div></div>{error ? <div className="form-error modal-error">{errorMessage(error)}</div> : null}<div className="modal-actions"><button className="btn btn-ghost" disabled={busy} onClick={() => onOpenChange(false)}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? t('saving', { ns: 'common' }) : t('roomSave')}</button></div></Modal>;
}
