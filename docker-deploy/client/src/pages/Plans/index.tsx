import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CalendarClock, Pencil, Play, Plus, Power, Trash2 } from 'lucide-react';
import { listRooms } from '@client/src/api/rooms';
import { listTemplates } from '@client/src/api/templates';
import { createPlan, deletePlan, listPlans, updatePlan } from '@client/src/api/plans';
import { generateTasksForPlan } from '@client/src/api/tasks';
import { errorMessage, listLocalUsers, type LocalProfile } from '@client/src/api/http';
import { CanRole } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatDateTime, formatNumber } from '@client/src/utils/format-locale';
import type { CheckPlan, CheckTemplate, MachineRoom } from '@shared/api.interface';
import type { PlanMaintenancePayload } from '../form-payloads';
import PlansFormDialog from './PlansFormDialog';

export default function PlansPage() {
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [plans, setPlans] = useState<CheckPlan[]>([]);
  const [rooms, setRooms] = useState<MachineRoom[]>([]);
  const [templates, setTemplates] = useState<CheckTemplate[]>([]);
  const [activePeople, setActivePeople] = useState<LocalProfile[]>([]);
  const [editing, setEditing] = useState<CheckPlan | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = () => { setLoading(true); setLoadError(null); return Promise.all([listPlans(), listRooms(), listTemplates(), listLocalUsers()]).then(([planData, roomData, templateData, people]) => { setPlans(planData); setRooms(roomData); setTemplates(templateData); setActivePeople(people); }).catch(setLoadError).finally(() => setLoading(false)); };
  useEffect(() => { void load(); }, []);
  const save = async ({ mode, payload }: PlanMaintenancePayload) => {
    if (mode === 'update' && editing) await updatePlan(editing.id, payload);
    else if (mode === 'create') await createPlan(payload);
    await load();
  };
  const toggle = async (plan: CheckPlan) => { if (!plan.enabled && !activePeople.some((person) => person.id === plan.executorId)) { toast.error(t('planChooseAssigneeFirst')); return; } try { await updatePlan(plan.id, { enabled: !plan.enabled }); await load(); } catch (toggleError) { toast.error(errorMessage(toggleError)); } };
  const remove = async (plan: CheckPlan) => { const name = field(plan.name, plan.nameTh); if (!confirm(t('planDeleteConfirm', { name }))) return; try { await deletePlan(plan.id); await load(); } catch (deleteError) { toast.error(errorMessage(deleteError)); } };
  const generate = async (plan: CheckPlan) => { try { const amount = await generateTasksForPlan(plan.id); toast.success(amount ? t('planGenerated', { count: formatNumber(amount, language) }) : t('planAlreadyExists')); } catch (generateError) { toast.error(errorMessage(generateError)); } };

  return <div><header className="page-head"><div><div className="eyebrow">{t('planEyebrow')}</div><h1 className="page-title">{t('planTitle')}</h1><p className="page-desc">{t('planDescription')}</p></div><CanRole roles={['admin']} fallback={null}><button className="btn btn-primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} />{t('planCreate')}</button></CanRole></header>{loading ? <div className="panel empty"><span className="spinner" />{t('loading', { ns: 'common' })}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div> : plans.length ? <div className="data-list">{plans.map((plan) => { const roomNames = plan.roomNames.map((name, index) => field(name, plan.roomNamesTh?.[index])).join(' / ') || t('planNoRooms'); return <article className="panel data-card" key={plan.id}><div className={`status-line ${plan.enabled ? 'green' : 'amber'}`} /><div className="card-main"><div className="card-tags"><span className={`badge ${plan.enabled ? 'badge-green' : 'badge-gray'}`}>{t(plan.enabled ? 'planGenerating' : 'roomStopped')}</span><span className="badge badge-blue">{field(plan.templateName, plan.templateNameTh)}</span><span className="badge badge-gray">{plan.cronExpression}</span>{!activePeople.some((person) => person.id === plan.executorId) ? <span className="badge badge-amber">{t('planNeedsAssignee')}</span> : null}</div><div className="card-title card-title-spaced">{field(plan.name, plan.nameTh)}</div><div className="card-sub break-words">{t('planRooms', { rooms: roomNames })} · {t('planExecutor', { name: field(plan.executorName, plan.executorNameTh) })}</div>{!activePeople.some((person) => person.id === plan.executorId) ? <p className="form-error">{t('planNeedsAssigneeHelp')}</p> : null}<div className="card-meta"><span>{t('planDeadlineHours', { count: formatNumber(plan.deadlineHours, language) })}</span><span>{t('createdAt', { ns: 'common', date: formatDateTime(plan.createdAt, language) })}</span></div></div><CanRole roles={['admin']} fallback={null}><div className="actions"><button className="btn btn-soft btn-sm" disabled={!plan.enabled || !activePeople.some((person) => person.id === plan.executorId)} onClick={() => void generate(plan)}><Play size={14} />{t('planGenerate')}</button><button className="btn btn-ghost btn-sm" disabled={!plan.enabled && !activePeople.some((person) => person.id === plan.executorId)} onClick={() => void toggle(plan)}><Power size={14} />{t(plan.enabled ? 'disable' : 'enable', { ns: 'common' })}</button><button className="btn btn-ghost btn-sm" onClick={() => { setEditing(plan); setOpen(true); }}><Pencil size={14} />{t('edit', { ns: 'common' })}</button><button className="btn btn-danger btn-sm" onClick={() => void remove(plan)}><Trash2 size={14} />{t('delete', { ns: 'common' })}</button></div></CanRole></article>; })}</div> : <div className="panel empty"><div className="empty-icon"><CalendarClock size={23} /></div><div className="empty-title">{t('planEmptyTitle')}</div><p>{t('planEmptyDescription')}</p></div>}<PlansFormDialog open={open} initial={editing} rooms={rooms.filter((room) => room.enabled)} templates={templates.filter((template) => template.enabled)} onOpenChange={setOpen} onSubmit={save} /></div>;
}
