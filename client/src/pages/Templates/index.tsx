import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Layers, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { listCheckItems } from '@client/src/api/items';
import { createTemplate, deleteTemplate, listTemplates, updateTemplate } from '@client/src/api/templates';
import { errorMessage } from '@client/src/api/http';
import { CanRole } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatDateTime, formatNumber } from '@client/src/utils/format-locale';
import type { CheckItemDef, CheckTemplate } from '@shared/api.interface';
import type { TemplateMaintenancePayload } from '../form-payloads';
import TemplatesFormDialog from './TemplatesFormDialog';

export default function TemplatesPage() {
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [templates, setTemplates] = useState<CheckTemplate[]>([]);
  const [items, setItems] = useState<CheckItemDef[]>([]);
  const [editing, setEditing] = useState<CheckTemplate | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = () => {
    setLoading(true);
    setLoadError(null);
    return Promise.all([listTemplates(), listCheckItems()]).then(([templateData, itemData]) => { setTemplates(templateData); setItems(itemData); }).catch(setLoadError).finally(() => setLoading(false));
  };
  useEffect(() => { void load(); }, []);
  const save = async (payload: TemplateMaintenancePayload) => {
    if (editing) await updateTemplate(editing.id, payload);
    else if (payload.nameTh) await createTemplate({ ...payload, nameTh: payload.nameTh });
    await load();
  };
  const toggle = async (item: CheckTemplate) => {
    try { await updateTemplate(item.id, { enabled: !item.enabled }); await load(); }
    catch (toggleError) { toast.error(errorMessage(toggleError)); }
  };
  const remove = async (item: CheckTemplate) => {
    const name = field(item.name, item.nameTh);
    if (!confirm(t('templateDeleteConfirm', { name }))) return;
    try { await deleteTemplate(item.id); await load(); }
    catch (deleteError) { toast.error(errorMessage(deleteError)); }
  };

  return <div>
    <header className="page-head"><div><div className="eyebrow">{t('templateEyebrow')}</div><h1 className="page-title">{t('templateTitle')}</h1><p className="page-desc">{t('templateDescription')}</p></div><CanRole roles={['admin']} fallback={null}><button className="btn btn-primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} />{t('templateCreate')}</button></CanRole></header>
    {loading ? <div className="panel empty"><span className="spinner" />{t('loading', { ns: 'common' })}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div> : templates.length ? <div className="data-list">{templates.map((template) => <article className="panel data-card" key={template.id}><div className={`status-line ${template.enabled ? 'green' : 'amber'}`} /><div className="card-main"><div className="card-tags"><span className={`badge ${template.enabled ? 'badge-green' : 'badge-gray'}`}>{t(template.enabled ? 'templateAvailable' : 'templateStopped')}</span><span className="badge badge-blue">{t('itemCount', { ns: 'common', count: formatNumber(template.itemIds.length, language) })}</span></div><div className="card-title card-title-spaced">{field(template.name, template.nameTh)}</div><div className="card-sub">{field(template.description, template.descriptionTh, t('templateNoDescription'))}</div><div className="card-meta"><span>{t('createdAt', { ns: 'common', date: formatDateTime(template.createdAt, language) })}</span></div></div><CanRole roles={['admin']} fallback={null}><div className="actions"><button className="btn btn-ghost btn-sm" onClick={() => void toggle(template)}><Power size={14} />{t(template.enabled ? 'disable' : 'enable', { ns: 'common' })}</button><button className="btn btn-ghost btn-sm" onClick={() => { setEditing(template); setOpen(true); }}><Pencil size={14} />{t('edit', { ns: 'common' })}</button><button className="btn btn-danger btn-sm" onClick={() => void remove(template)}><Trash2 size={14} />{t('delete', { ns: 'common' })}</button></div></CanRole></article>)}</div> : <div className="panel empty"><div className="empty-icon"><Layers size={23} /></div><div className="empty-title">{t('templateEmptyTitle')}</div><p>{t('templateEmptyDescription')}</p></div>}
    <TemplatesFormDialog open={open} initial={editing} items={items.filter((item) => item.enabled)} onOpenChange={setOpen} onSubmit={save} />
  </div>;
}
