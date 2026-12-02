import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, ArrowRight, Camera, CheckCircle2, Clock3, Loader2, Send } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { errorMessage, httpStatus } from '@client/src/api/http';
import { getTask, submitTask } from '@client/src/api/tasks';
import { useAuth } from '@client/src/app/auth';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import PhotoCapture from '@client/src/components/inspection/PhotoCapture';
import PhotoGallery from '@client/src/components/inspection/PhotoGallery';
import { formatNumber, formatRelativeDeadline } from '@client/src/utils/format-locale';
import type { CheckTask, TaskCheckItem } from '@shared/api.interface';

type ValueItem = TaskCheckItem & { minValue?: string; maxValue?: string };

function Item({ item, readOnly, roomName, inspectorName, onChange }: { item: TaskCheckItem; readOnly: boolean; roomName: string; inspectorName: string; onChange: (next: TaskCheckItem) => void }) {
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const abnormal = item.result === 'abnormal';
  const name = field(item.name, item.nameTh);
  const category = field(item.category, item.categoryTh);
  const standard = field(item.standard, item.standardTh, t('executeDefaultStandard', { ns: 'ui' }));
  const method = field(item.method, item.methodTh, '');
  return <section className="inspection-item fade-in">
    <div className="inspection-heading"><div><div className="eyebrow inspection-eyebrow">{t('executeCheckNumber', { ns: 'ui', number: formatNumber(item.sort, language, { minimumIntegerDigits: 2, useGrouping: false }), category })}</div><h3>{name}</h3><p className="inspection-standard">{standard}{method ? ` · ${t('executeMethod', { ns: 'ui', method })}` : ''}</p></div>{item.exceptionLevel !== 'normal' ? <span className={`badge ${item.exceptionLevel === 'urgent' ? 'badge-red' : 'badge-amber'}`}>{t(item.exceptionLevel === 'urgent' ? 'levelUrgent' : 'levelImportant', { ns: 'common' })}</span> : null}</div>
    {item.resultType === 'value' ? <div className="field inspection-field"><label>{t('executeValue', { ns: 'ui' })}{item.unit ? ` (${item.unit})` : ''}</label><input className="input console-input" value={item.value} disabled={readOnly} onChange={(event) => { const value = event.target.value; const number = Number(value); const min = Number((item as ValueItem).minValue); const max = Number((item as ValueItem).maxValue); const result = value && Number.isFinite(number) && ((Number.isFinite(min) && number < min) || (Number.isFinite(max) && number > max)) ? 'abnormal' : item.result; onChange({ ...item, value, result }); }} /></div> : null}
    <div className="choice-row"><button className={`choice ok ${item.result === 'normal' ? 'selected' : ''}`} disabled={readOnly} onClick={() => onChange({ ...item, result: 'normal' })}><CheckCircle2 size={16} className="choice-icon" />{t('resultNormal', { ns: 'common' })}</button><button className={`choice bad ${item.result === 'abnormal' ? 'selected' : ''}`} disabled={readOnly} onClick={() => onChange({ ...item, result: 'abnormal' })}><AlertTriangle size={16} className="choice-icon" />{t('resultAbnormal', { ns: 'common' })}</button></div>
    {abnormal ? <div className="field inspection-field"><label className="danger-label">{t('executeAbnormalDescription', { ns: 'ui' })}</label><textarea className="textarea console-input" value={item.description} disabled={readOnly} placeholder={t('executeAbnormalPlaceholder', { ns: 'ui' })} onChange={(event) => onChange({ ...item, description: event.target.value })} /></div> : null}
    {item.photoMode !== 'none' ? <div className="inspection-field"><div className="photo-label"><Camera size={14} className="choice-icon" />{t('executePhotos', { ns: 'ui' })} · {t(item.photoMode === 'required' ? 'executePhotoRequired' : 'executePhotoOptional', { ns: 'ui' })}{item.photoCount ? ` · ${t('executePhotoMaximum', { ns: 'ui', count: formatNumber(item.photoCount, language) })}` : ''}</div>{readOnly ? <PhotoGallery photos={item.photos} label={t('executePhotos', { ns: 'ui' })} /> : <PhotoCapture roomName={roomName} inspectorName={inspectorName} photos={item.photos} onChange={(photos) => onChange({ ...item, photos })} />}</div> : null}
    <div className="field inspection-field"><label>{t('executeRemark', { ns: 'ui' })}</label><input className="input console-input" value={item.remark} disabled={readOnly} placeholder={t('executeRemarkPlaceholder', { ns: 'ui' })} onChange={(event) => onChange({ ...item, remark: event.target.value })} /></div>
  </section>;
}

export default function TaskExecutePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: profile } = useAuth();
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [task, setTask] = useState<CheckTask | null>(null);
  const [items, setItems] = useState<TaskCheckItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [active, setActive] = useState(0);
  const load = () => {
    if (!id) { setLoading(false); return Promise.resolve(); }
    setLoading(true);
    setLoadError(null);
    return getTask(id).then((data) => { setTask(data); setItems(data.items); }).catch(setLoadError).finally(() => setLoading(false));
  };
  useEffect(() => { void load(); }, [id]);
  const completed = items.filter((item) => Boolean(item.result)).length;
  const readOnly = task?.status === 'completed' || task?.executorId !== profile?.id;
  const current = items[active];
  const update = (index: number, next: TaskCheckItem) => setItems((old) => old.map((item, itemIndex) => itemIndex === index ? next : item));

  async function submit() {
    const missing = items.find((item) => !item.result);
    if (missing) { toast.error(t('executeMissingResult', { name: field(missing.name, missing.nameTh) })); setActive(items.indexOf(missing)); return; }
    const missingPhoto = items.find((item) => item.photoMode === 'required' && !item.photos.length);
    if (missingPhoto) { toast.error(t('executeMissingPhoto', { name: field(missingPhoto.name, missingPhoto.nameTh) })); setActive(items.indexOf(missingPhoto)); return; }
    const missingDescription = items.find((item) => item.result === 'abnormal' && !item.description.trim());
    if (missingDescription) { toast.error(t('executeMissingDescription', { name: field(missingDescription.name, missingDescription.nameTh) })); setActive(items.indexOf(missingDescription)); return; }
    if (!id) return;
    setSubmitting(true);
    try { await submitTask(id, { items }); toast.success(t('executeSubmitSuccess')); navigate('/tasks'); }
    catch (submitError) { toast.error(errorMessage(submitError)); }
    finally { setSubmitting(false); }
  }

  if (loading) return <div className="panel empty"><Loader2 className="spin" size={26} /><p>{t('executeLoading')}</p></div>;
  if (loadError && httpStatus(loadError) === 403) return <div className="panel empty"><AlertTriangle size={26} /><div className="empty-title">{errorMessage(loadError)}</div><Link className="btn btn-primary empty-action" to="/tasks">{t('executeReturnTasks')}</Link></div>;
  if (loadError && httpStatus(loadError) === 404) return <div className="panel empty"><AlertTriangle size={26} /><div className="empty-title">{t('executeNotFound')}</div><Link className="btn btn-primary empty-action" to="/tasks">{t('executeReturnTasks')}</Link></div>;
  if (loadError) return <div className="panel empty"><AlertTriangle size={26} /><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div>;
  if (!task) return <div className="panel empty"><AlertTriangle size={26} /><div className="empty-title">{t('executeNotFound')}</div><Link className="btn btn-primary empty-action" to="/tasks">{t('executeReturnTasks')}</Link></div>;
  const roomName = field(task.roomName, task.roomNameTh, t('taskUnlinkedRoom'));
  const inspectorName = field(profile?.name, profile?.nameTh, '');
  return <div className="console"><div className="console-top"><div className="console-summary"><div><Link to="/tasks" className="console-back"><ArrowLeft size={14} className="inline-icon" />{t('executeBackList')}</Link><div className="eyebrow console-eyebrow">{t('executeEyebrow')}</div><h2>{roomName}</h2><div className="muted console-plan">{field(task.planName, task.planNameTh, t('taskTemporaryPlan'))} · {task.taskNo}</div></div><div className="console-progress"><div className="muted progress-label">{t('executeProgress')}</div><strong>{formatNumber(completed, language)}<span> / {formatNumber(items.length, language)}</span></strong><div className="muted progress-deadline"><Clock3 size={12} className="inline-icon" />{formatRelativeDeadline(task.deadline, language)}</div></div></div><div className="progress-track"><div className="progress-value" style={{ width: `${items.length ? completed / items.length * 100 : 0}%` }} /></div></div><div className="console-body">{current ? <Item item={current} readOnly={readOnly ?? false} roomName={roomName} inspectorName={inspectorName} onChange={(next) => update(active, next)} /> : <div className="empty console-empty">{t('executeNoItems')}</div>}<div className="item-pagination">{items.map((item, index) => <button key={item.itemId + index} className={`btn btn-sm ${index === active ? 'btn-primary' : item.result === 'abnormal' ? 'btn-danger' : item.result ? 'btn-soft' : 'btn-dark'}`} onClick={() => setActive(index)}>{formatNumber(index + 1, language)}</button>)}</div></div>{!readOnly ? <div className="console-actions"><button className="btn btn-dark" disabled={active === 0} onClick={() => setActive((value) => value - 1)}><ArrowLeft size={15} />{t('executePrevious')}</button><button className="btn btn-dark next-action" disabled={active >= items.length - 1} onClick={() => setActive((value) => value + 1)}>{t('executeNext')}<ArrowRight size={15} /></button><button className="btn btn-primary" onClick={() => void submit()} disabled={submitting}><Send size={15} />{submitting ? t('submitting', { ns: 'common' }) : t('executeSubmit')}</button></div> : null}</div>;
}
