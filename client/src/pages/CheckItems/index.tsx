import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ClipboardList, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { createCheckItem, deleteCheckItem, listCheckItems, updateCheckItem } from '@client/src/api/items';
import { errorMessage } from '@client/src/api/http';
import { CanRole } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatNumber } from '@client/src/utils/format-locale';
import type { CheckItemDef } from '@shared/api.interface';
import type { CheckItemMaintenancePayload } from '../form-payloads';
import CheckItemsFormDialog from './CheckItemsFormDialog';

const levelTone: Record<string, string> = { urgent: 'badge-red', important: 'badge-amber', normal: 'badge-gray' };
const levelKey: Record<string, string> = { urgent: 'levelUrgent', important: 'levelImportant', normal: 'levelNormal' };

export default function CheckItemsPage() {
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [items, setItems] = useState<CheckItemDef[]>([]);
  const [category, setCategory] = useState('all');
  const [editing, setEditing] = useState<CheckItemDef | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = () => {
    setLoading(true);
    setLoadError(null);
    return listCheckItems().then(setItems).catch(setLoadError).finally(() => setLoading(false));
  };
  useEffect(() => { void load(); }, []);
  const shown = useMemo(() => items.filter((item) => category === 'all' || item.category === category).sort((a, b) => a.sort - b.sort), [items, category]);
  const categories = [...new Map(items.map((item) => [item.category, item])).values()];
  const save = async (payload: CheckItemMaintenancePayload) => {
    if (editing) await updateCheckItem(editing.id, payload);
    else if (payload.nameTh) await createCheckItem({ ...payload, nameTh: payload.nameTh });
    await load();
  };
  const toggle = async (item: CheckItemDef) => {
    try { await updateCheckItem(item.id, { enabled: !item.enabled }); await load(); }
    catch (toggleError) { toast.error(errorMessage(toggleError)); }
  };
  const remove = async (item: CheckItemDef) => {
    const name = field(item.name, item.nameTh);
    if (!confirm(t('itemDeleteConfirm', { name }))) return;
    try { await deleteCheckItem(item.id); await load(); }
    catch (deleteError) { toast.error(errorMessage(deleteError)); }
  };

  return <div>
    <header className="page-head"><div><div className="eyebrow">{t('itemEyebrow')}</div><h1 className="page-title">{t('itemTitle')}</h1><p className="page-desc">{t('itemDescription')}</p></div><CanRole roles={['admin']} fallback={null}><button className="btn btn-primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} />{t('itemCreate')}</button></CanRole></header>
    <section className="panel toolbar"><select className="select category-filter" value={category} onChange={(event) => setCategory(event.target.value)} aria-label={t('itemAllCategories')}><option value="all">{t('itemAllCategories')}</option>{categories.map((item) => <option key={item.category} value={item.category}>{field(item.category, item.categoryTh)}</option>)}</select><span className="toolbar-count">{t('itemTotal', { count: formatNumber(shown.length, language) })}</span></section>
    {loading ? <div className="panel empty"><span className="spinner" />{t('loading', { ns: 'common' })}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div> : shown.length ? <div className="data-list">{shown.map((item) => <article className="panel data-card" key={item.id}><div className={`status-line ${item.exceptionLevel === 'urgent' ? 'red' : item.exceptionLevel === 'important' ? 'amber' : ''}`} /><div className="card-main"><div className="card-tags"><span className="badge badge-blue">{item.code}</span><span className="badge badge-gray">{field(item.category, item.categoryTh)}</span><span className={`badge ${levelTone[item.exceptionLevel]}`}>{t(levelKey[item.exceptionLevel], { ns: 'common' })}</span>{item.photoMode === 'required' ? <span className="badge badge-amber">{t('photoModeRequired', { ns: 'common' })}</span> : null}</div><div className="card-title card-title-spaced">{field(item.name, item.nameTh)}</div><div className="card-sub">{t('itemStandardMethod', { standard: field(item.standard, item.standardTh), method: field(item.method, item.methodTh) })}</div><div className="card-meta"><span>{item.resultType === 'value' ? t('itemValueRange', { min: item.minValue ?? '-', max: item.maxValue ?? '-', unit: item.unit ?? '' }) : t('itemNormalJudgement')}</span><span>{t(item.enabled ? 'enabled' : 'disabled', { ns: 'common' })}</span></div></div><CanRole roles={['admin']} fallback={null}><div className="actions"><button className="btn btn-ghost btn-sm" onClick={() => void toggle(item)}><Power size={14} />{t(item.enabled ? 'disable' : 'enable', { ns: 'common' })}</button><button className="btn btn-ghost btn-sm" onClick={() => { setEditing(item); setOpen(true); }}><Pencil size={14} />{t('edit', { ns: 'common' })}</button><button className="btn btn-danger btn-sm" onClick={() => void remove(item)}><Trash2 size={14} />{t('delete', { ns: 'common' })}</button></div></CanRole></article>)}</div> : <div className="panel empty"><div className="empty-icon"><ClipboardList size={23} /></div><div className="empty-title">{t('itemEmptyTitle')}</div></div>}
    <CheckItemsFormDialog open={open} initial={editing} onOpenChange={setOpen} onSubmit={save} />
  </div>;
}
