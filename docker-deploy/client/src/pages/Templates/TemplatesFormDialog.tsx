import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@client/src/components/Modal';
import { errorMessage, localizedError } from '@client/src/api/http';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { bilingualPriorityClass, formatNumber } from '@client/src/utils/format-locale';
import { buildTemplateCreatePayload, buildTemplateUpdatePayload, type TemplateMaintenancePayload } from '../form-payloads';
import type { CheckItemDef, CheckTemplate } from '@shared/api.interface';

export default function TemplatesFormDialog({ open, initial, items, onOpenChange, onSubmit }: { open: boolean; initial: CheckTemplate | null; items: CheckItemDef[]; onOpenChange: (open: boolean) => void; onSubmit: (payload: TemplateMaintenancePayload) => Promise<void> }) {
  const { t } = useTranslation(['ui', 'common', 'validation']);
  const { field, language } = useLocalizedField();
  const [form, setForm] = useState({ name: '', nameTh: '', description: '', descriptionTh: '' });
  const [ids, setIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (open) {
      setForm({ name: initial?.name ?? '', nameTh: initial?.nameTh ?? '', description: initial?.description ?? '', descriptionTh: initial?.descriptionTh ?? '' });
      setIds(initial?.itemIds ?? []);
      setError(null);
    }
  }, [open, initial]);
  const groups = useMemo(() => {
    const map = new Map<string, CheckItemDef[]>();
    for (const item of items) map.set(item.category, [...(map.get(item.category) ?? []), item]);
    return [...map.entries()];
  }, [items]);
  const update = (key: keyof typeof form, value: string) => setForm((old) => ({ ...old, [key]: value }));
  const toggle = (id: string) => setIds((old) => old.includes(id) ? old.filter((value) => value !== id) : [...old, id]);

  async function save() {
    if (!form.name.trim() || (!initial && !form.nameTh.trim())) { setError(localizedError('templateNameRequired', 'validation')); return; }
    if (!ids.length) { setError(localizedError('templateItemRequired', 'validation')); return; }
    setBusy(true); setError(null);
    try {
      const value = { ...form, itemIds: ids };
      await onSubmit(initial
        ? { mode: 'update', payload: buildTemplateUpdatePayload(value) }
        : { mode: 'create', payload: buildTemplateCreatePayload(value) });
      onOpenChange(false);
    }
    catch (saveError) { setError(saveError); }
    finally { setBusy(false); }
  }

  const historicalFallback = Boolean(initial && !initial.nameTh?.trim());
  return <Modal open={open} title={initial ? t('templateEditTitle') : t('templateCreateTitle')} busy={busy} onClose={() => onOpenChange(false)}>
    <div className={`bilingual-form ${bilingualPriorityClass(language)}`}>
      <div className="field bilingual-field zh-field"><label>{t('templateNameZh')}</label><input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} /></div>
      <div className="field bilingual-field th-field"><label>{t('templateNameTh')}</label><input className="input" value={form.nameTh} onChange={(event) => update('nameTh', event.target.value)} />{historicalFallback && !form.nameTh.trim() ? <small>{t('fallbackHint', { ns: 'common' })}</small> : null}</div>
      <div className="field bilingual-field zh-field"><label>{t('templateDescriptionZh')}</label><textarea className="textarea" value={form.description} onChange={(event) => update('description', event.target.value)} /></div>
      <div className="field bilingual-field th-field"><label>{t('templateDescriptionTh')}</label><textarea className="textarea" value={form.descriptionTh} onChange={(event) => update('descriptionTh', event.target.value)} />{form.description.trim() && !form.descriptionTh.trim() ? <small>{t('fallbackHint', { ns: 'common' })}</small> : null}</div>
      <div className="field field-full"><label>{t('templateItemsSelected', { count: formatNumber(ids.length, language) })}</label><div className="selection-list">{groups.map(([category, group]) => <section key={category} className="selection-group"><strong>{field(category, group[0]?.categoryTh)}</strong>{group.map((item) => <label className={`selection-item ${ids.includes(item.id) ? 'selected' : ''}`} key={item.id}><input type="checkbox" checked={ids.includes(item.id)} onChange={() => toggle(item.id)} /><span><b>{item.code} · {field(item.name, item.nameTh)}</b><small>{field(item.standard, item.standardTh, t('templateNoStandard'))}</small></span></label>)}</section>)}</div></div>
    </div>
    {error ? <div className="form-error modal-error">{errorMessage(error)}</div> : null}
    <div className="modal-actions"><button className="btn btn-ghost" disabled={busy} onClick={() => onOpenChange(false)}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busy} onClick={() => void save()}>{busy ? t('saving', { ns: 'common' }) : t('templateSave')}</button></div>
  </Modal>;
}
