import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@client/src/components/Modal';
import { errorMessage, listLocalUsers, localizedError, type LocalProfile } from '@client/src/api/http';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { bilingualPriorityClass, formatNumber } from '@client/src/utils/format-locale';
import { buildPlanCreatePayload, buildPlanUpdatePayload, type PlanMaintenancePayload } from '../form-payloads';
import type { CheckPlan, CheckTemplate, MachineRoom } from '@shared/api.interface';
import { isValidCronExpression } from '@shared/cron';

export default function PlansFormDialog({ open, initial, rooms, templates, onOpenChange, onSubmit }: { open: boolean; initial: CheckPlan | null; rooms: MachineRoom[]; templates: CheckTemplate[]; onOpenChange: (open: boolean) => void; onSubmit: (payload: PlanMaintenancePayload) => Promise<void> }) {
  const { t } = useTranslation(['ui', 'common', 'validation']);
  const { field, language } = useLocalizedField();
  const [users, setUsers] = useState<LocalProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [form, setForm] = useState({ name: '', nameTh: '', roomIds: [] as string[], templateId: '', cronExpression: '0 9 * * *', executorId: '', deadlineHours: '2' });
  useEffect(() => {
    if (open) {
      setForm({ name: initial?.name ?? '', nameTh: initial?.nameTh ?? '', roomIds: initial?.roomIds ?? [], templateId: initial?.templateId ?? '', cronExpression: initial?.cronExpression ?? '0 9 * * *', executorId: initial?.executorId ?? '', deadlineHours: String(initial?.deadlineHours ?? 2) });
      setError(null);
      void listLocalUsers().then((data) => setUsers(data.filter((user) => user.role === 'inspector' || user.role === 'admin'))).catch(() => setUsers([]));
    }
  }, [open, initial]);
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((old) => ({ ...old, [key]: value }));
  const toggleRoom = (id: string) => update('roomIds', form.roomIds.includes(id) ? form.roomIds.filter((value) => value !== id) : [...form.roomIds, id]);

  async function save() {
    const hours = Number(form.deadlineHours);
    if (!form.name.trim() || (!initial && !form.nameTh.trim()) || !form.roomIds.length || !form.templateId || !form.executorId) { setError(localizedError('planRequired', 'validation')); return; }
    if (!isValidCronExpression(form.cronExpression)) { setError(localizedError('cronInvalid', 'validation')); return; }
    if (!Number.isFinite(hours) || hours <= 0) { setError(localizedError('deadlinePositive', 'validation')); return; }
    const user = users.find((item) => item.id === form.executorId);
    if (!user) { setError(localizedError('executorInvalid', 'validation')); return; }
    setBusy(true); setError(null);
    try {
      const value = { name: form.name, nameTh: form.nameTh, roomIds: form.roomIds, templateId: form.templateId, cronExpression: form.cronExpression, executorId: user.id, executorName: user.name, executorNameTh: user.nameTh, deadlineHours: hours };
      await onSubmit(initial
        ? { mode: 'update', payload: buildPlanUpdatePayload(value) }
        : { mode: 'create', payload: buildPlanCreatePayload(value) });
      onOpenChange(false);
    }
    catch (saveError) { setError(saveError); }
    finally { setBusy(false); }
  }

  const historicalFallback = Boolean(initial && !initial.nameTh?.trim());
  const presets = [[t('planDailyNine'), '0 9 * * *'], [t('planMondayNine'), '0 9 * * 1'], [t('planMonthFirstNine'), '0 9 1 * *']];
  return <Modal open={open} title={initial ? t('planEditTitle') : t('planCreateTitle')} busy={busy} onClose={() => onOpenChange(false)}>
    <div className={`bilingual-form ${bilingualPriorityClass(language)}`}>
      <div className="field bilingual-field zh-field"><label>{t('planNameZh')}</label><input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} /></div>
      <div className="field bilingual-field th-field"><label>{t('planNameTh')}</label><input className="input" value={form.nameTh} onChange={(event) => update('nameTh', event.target.value)} />{historicalFallback && !form.nameTh.trim() ? <small>{t('fallbackHint', { ns: 'common' })}</small> : null}</div>
      <div className="field field-full"><label>{t('planAssociatedRooms', { count: formatNumber(form.roomIds.length, language) })}</label><div className="option-grid">{rooms.map((room) => <label key={room.id} className={`option-check ${form.roomIds.includes(room.id) ? 'selected' : ''}`}><input type="checkbox" checked={form.roomIds.includes(room.id)} onChange={() => toggleRoom(room.id)} />{field(room.name, room.nameTh)}</label>)}</div></div>
      <div className="field"><label>{t('planTemplate')}</label><select className="select" value={form.templateId} onChange={(event) => update('templateId', event.target.value)}><option value="">{t('planTemplatePlaceholder')}</option>{templates.map((template) => <option key={template.id} value={template.id}>{t('planTemplateOption', { name: field(template.name, template.nameTh), count: formatNumber(template.itemIds.length, language) })}</option>)}</select></div>
      <div className="field"><label>{t('planExecutorLabel')}</label><select className="select" value={form.executorId} onChange={(event) => update('executorId', event.target.value)}><option value="">{t('planExecutorPlaceholder')}</option>{users.map((user) => <option key={user.id} value={user.id}>{field(user.name, user.nameTh)} ({user.employeeId})</option>)}</select></div>
      <div className="field"><label>{t('planCron')}</label><input className="input" value={form.cronExpression} onChange={(event) => update('cronExpression', event.target.value)} placeholder="0 9 * * *" /></div>
      <div className="field"><label>{t('planDeadlineLabel')}</label><input className="input" type="number" min="1" value={form.deadlineHours} onChange={(event) => update('deadlineHours', event.target.value)} /></div>
      <div className="field field-full"><label>{t('planCommonTimes')}</label><div className="preset-row">{presets.map(([label, value]) => <button type="button" className="btn btn-soft btn-sm" key={value} onClick={() => update('cronExpression', value)}>{label}</button>)}</div></div>
    </div>
    {error ? <div className="form-error modal-error">{errorMessage(error)}</div> : null}
    <div className="modal-actions"><button className="btn btn-ghost" disabled={busy} onClick={() => onOpenChange(false)}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? t('saving', { ns: 'common' }) : t('planSave')}</button></div>
  </Modal>;
}
