import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowRight, CalendarDays, CheckCircle2, Clock3, Filter, MapPin, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Modal } from '@client/src/components/Modal';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';
import { useAuth } from '@client/src/app/auth';
import { listRooms } from '@client/src/api/rooms';
import { errorMessage, listLocalUsers, type LocalProfile } from '@client/src/api/http';
import { listTasks, reassignTask } from '@client/src/api/tasks';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatDate, formatNumber, formatRelativeDeadline } from '@client/src/utils/format-locale';
import type { CheckTask, MachineRoom, TaskListResponse, TaskStatus } from '@shared/api.interface';

const statusTone: Record<TaskStatus, string> = { pending: 'badge-amber', completed: 'badge-green', overdue: 'badge-red' };
const statusKey: Record<TaskStatus, string> = { pending: 'statusTaskPending', completed: 'statusTaskCompleted', overdue: 'statusTaskOverdue' };
function Badge({ status }: { status: TaskStatus }) { const { t } = useTranslation('common'); return <span className={`badge ${statusTone[status]}`}><span>●</span>{t(statusKey[status])}</span>; }
function Kpi({ title, value, note, icon: Icon, tone }: { title: string; value: string; note: string; icon: typeof Clock3; tone: string }) { return <div className="panel kpi fade-in"><div className="kpi-top"><span className="kpi-label">{title}</span><span className="kpi-icon" style={{ color: tone }}><Icon size={16} /></span></div><div className="kpi-value">{value}</div><div className="kpi-note">{note}</div></div>; }
function TaskCard({ task, onOpen, onReassign, user, activePeople, personnelLoaded }: { task: CheckTask; onOpen: () => void; onReassign: () => void; user: LocalProfile | null; activePeople: LocalProfile[]; personnelLoaded: boolean }) {
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const color = task.status === 'completed' ? 'green' : task.status === 'overdue' ? 'red' : 'amber';
  const canExecute = task.executorId === user?.id;
  return <article className="panel task-card fade-in"><div className={`status-line ${color}`} /><div className="card-main"><div className="card-tags"><Badge status={task.status} />{user?.role === 'admin' && personnelLoaded && task.status !== 'completed' && !activePeople.some((person) => person.id === task.executorId) ? <span className="badge badge-red">{t('taskNeedsReassign')}</span> : null}<span className="card-sub">{task.taskNo}</span>{task.frequency ? <span className="badge badge-gray">{task.frequency === 'cron' ? t('frequencyCron', { ns: 'common' }) : task.frequency}</span> : null}</div><div className="card-title card-title-spaced">{field(task.roomName, task.roomNameTh, t('taskUnlinkedRoom', { ns: 'ui' }))}</div><div className="card-sub">{field(task.planName, task.planNameTh, t('taskTemporaryPlan', { ns: 'ui' }))} · {field(task.executorName, task.executorNameTh, t('taskNoExecutor', { ns: 'ui' }))}</div><div className="card-meta"><span><Clock3 size={13} className="inline-icon" />{t('taskDeadline', { ns: 'ui', date: formatRelativeDeadline(task.deadline, language) })}</span><span><CheckCircle2 size={13} className="inline-icon" />{t('itemCount', { ns: 'common', count: formatNumber(task.items.length, language) })}</span><span><CalendarDays size={13} className="inline-icon" />{t('taskPlannedDate', { ns: 'ui', date: formatDate(task.plannedDate, language) })}</span></div></div><div className="card-action assignment-actions"><button className={`btn ${task.status === 'completed' || !canExecute ? 'btn-ghost' : 'btn-primary'} btn-sm`} onClick={onOpen}>{task.status === 'completed' || !canExecute ? t('taskViewOnly') : t('taskStart', { ns: 'ui' })}<ArrowRight size={14} /></button>{user?.role === 'admin' && task.status !== 'completed' ? <button className="btn btn-soft btn-sm" onClick={onReassign}>{t('taskReassign')}</button> : null}</div></article>;
}

export default function TasksPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [reassigning, setReassigning] = useState<CheckTask | null>(null);
  const [people, setPeople] = useState<LocalProfile[]>([]);
  const [activePeople, setActivePeople] = useState<LocalProfile[]>([]);
  const [personnelLoaded, setPersonnelLoaded] = useState(false);
  const [executorId, setExecutorId] = useState('');
  const [assignmentError, setAssignmentError] = useState<unknown>(null);
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [tab, setTab] = useState<'all' | TaskStatus>('all');
  const [roomId, setRoomId] = useState('all');
  const [rooms, setRooms] = useState<MachineRoom[]>([]);
  const [result, setResult] = useState<TaskListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { void listRooms().then(setRooms).catch(() => undefined); }, []);
  useEffect(() => { if (user?.role === 'admin') { setPersonnelLoaded(false); void listLocalUsers().then((people) => { setActivePeople(people); setPersonnelLoaded(true); }).catch(() => setPersonnelLoaded(false)); } }, [user?.role, refresh]);
  const startReassign = (task: CheckTask) => {
    setReassigning(task); setExecutorId(''); setPeople([]); setAssignmentError(null);
    void listLocalUsers().then(setPeople).catch(setAssignmentError);
  };
  async function saveReassign() {
    if (!reassigning || !executorId || assignmentBusy) return;
    setAssignmentBusy(true); setAssignmentError(null);
    try { await reassignTask(reassigning.id, executorId); toast.success(t('taskReassignSuccess')); setReassigning(null); setRefresh((value) => value + 1); }
    catch (failure) { setAssignmentError(failure); }
    finally { setAssignmentBusy(false); }
  }
  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    listTasks({ status: tab === 'all' ? undefined : tab, roomId: roomId === 'all' ? undefined : roomId, page: 1, pageSize: 30 })
      .then((data) => { if (live) setResult(data); })
      .catch((loadError) => { if (live) setError(errorMessage(loadError)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [tab, roomId, t, refresh]);
  const tasks = result?.items ?? [];
  const counts = useMemo(() => ({ pending: tasks.filter((item) => item.status === 'pending').length, completed: tasks.filter((item) => item.status === 'completed').length, overdue: tasks.filter((item) => item.status === 'overdue').length }), [tasks]);
  const tabs: Array<'all' | TaskStatus> = ['all', 'pending', 'completed', 'overdue'];
  return <div><header className="page-head"><div><div className="eyebrow">{t('taskEyebrow')}</div><h1 className="page-title">{t('taskTitle')}</h1><p className="page-desc">{t('taskDescription')}</p></div><div className="actions"><button className="btn btn-ghost" onClick={() => setRefresh((value) => value + 1)}><RefreshCw size={15} />{t('refresh', { ns: 'common' })}</button></div></header><div className="kpi-grid kpi-spacing"><Kpi title={t('statusTaskPending', { ns: 'common' })} value={formatNumber(counts.pending, language)} note={t('taskPendingNote')} icon={Clock3} tone="#bd7100" /><Kpi title={t('statusTaskCompleted', { ns: 'common' })} value={formatNumber(counts.completed, language)} note={t('taskCompletedNote')} icon={CheckCircle2} tone="#159570" /><Kpi title={t('statusTaskOverdue', { ns: 'common' })} value={formatNumber(counts.overdue, language)} note={t('taskOverdueNote')} icon={AlertCircle} tone="#d9485f" /><Kpi title={t('taskTotal')} value={formatNumber(result?.total ?? 0, language)} note={t('taskTotalNote')} icon={MapPin} tone="#2563eb" /></div><section className="panel toolbar"><div className="tabs">{tabs.map((value) => <button key={value} className={`tab ${tab === value ? 'active' : ''}`} onClick={() => setTab(value)}>{value === 'all' ? t('all', { ns: 'common' }) : t(statusKey[value], { ns: 'common' })}</button>)}</div><div className="room-filter"><Filter size={15} color="#667085" /><select className="select" value={roomId} onChange={(event) => setRoomId(event.target.value)} aria-label={t('taskAllRooms')}><option value="all">{t('taskAllRooms')}</option>{rooms.map((room) => <option value={room.id} key={room.id}>{field(room.name, room.nameTh)}</option>)}</select></div></section>{loading ? <div className="panel empty"><div className="empty-icon"><RefreshCw size={22} className="spin" /></div><div>{t('taskLoading')}</div></div> : error ? <div className="panel empty"><div className="empty-icon"><AlertCircle size={22} /></div><div className="empty-title">{error || t('taskLoadError')}</div><button className="btn btn-primary btn-sm empty-action" onClick={() => setRefresh((value) => value + 1)}>{t('retry', { ns: 'common' })}</button></div> : tasks.length ? <div className="task-list">{tasks.map((task) => <TaskCard key={task.id} task={task} user={user} activePeople={activePeople} personnelLoaded={personnelLoaded} onOpen={() => navigate(`/tasks/${task.id}/execute`)} onReassign={() => startReassign(task)} />)}</div> : <div className="panel empty"><div className="empty-icon"><CheckCircle2 size={22} /></div><div className="empty-title">{t('taskEmptyTitle')}</div><p>{t('taskEmptyDescription')}</p></div>}<Modal open={Boolean(reassigning)} title={t('taskReassign')} busy={assignmentBusy} onClose={() => setReassigning(null)}><p className="modal-desc">{t('taskReassignHelp')} · {field(reassigning?.executorName, reassigning?.executorNameTh)}</p><div className="field"><label htmlFor="task-new-executor">{t('taskChooseExecutor')}</label><select id="task-new-executor" className="select" value={executorId} onChange={(event) => setExecutorId(event.target.value)}><option value="">{t('taskChooseExecutor')}</option>{people.filter((person) => person.id !== reassigning?.executorId).map((person) => <option key={person.id} value={person.id}>{field(person.name, person.nameTh)} ({person.employeeId})</option>)}</select></div><LanguageSwitcher />{assignmentError ? <div role="alert" className="form-error modal-error">{errorMessage(assignmentError)}</div> : null}<div className="modal-actions assignment-actions"><button className="btn btn-ghost" disabled={assignmentBusy} onClick={() => setReassigning(null)}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={!executorId || assignmentBusy} onClick={() => void saveReassign()}>{t('confirmSubmit', { ns: 'common' })}</button></div></Modal></div>;
}
