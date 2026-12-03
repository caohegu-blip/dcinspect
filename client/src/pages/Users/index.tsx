import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Copy, Pencil, Plus, RotateCcw, Users, Power } from 'lucide-react';
import { useAuth } from '@client/src/app/auth';
import { createManagedUser, listManagedUsers, resetManagedPassword, updateManagedUser } from '@client/src/api/users';
import { listPlans } from '@client/src/api/plans';
import type { CheckPlan } from '@shared/api.interface';
import { errorMessage } from '@client/src/api/http';
import { Modal } from '@client/src/components/Modal';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatNumber } from '@client/src/utils/format-locale';
import type { CreateUserRequest, ManagedUser, UpdateUserRequest } from '@shared/api.interface';
import UserFormDialog from './UserFormDialog';

export interface PendingEdit {
  account: ManagedUser;
  payload: UpdateUserRequest;
}

export function createPendingEdit(account: ManagedUser, payload: UpdateUserRequest): PendingEdit {
  return { account, payload };
}

export function editConfirmationNames(pending: PendingEdit): Pick<ManagedUser, 'name' | 'nameTh'> {
  return {
    name: pending.payload.name ?? pending.account.name,
    nameTh: pending.payload.nameTh ?? pending.account.nameTh,
  };
}

export default function UsersPage() {
  const { user } = useAuth();
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [plans, setPlans] = useState<CheckPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [initialPassword, setInitialPassword] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ kind: 'toggle' | 'reset'; account: ManagedUser } | null>(null);
  const [pendingEdit, setPendingEdit] = useState<PendingEdit | null>(null);
  // The route is protected as well; this guard prevents any fetch if mounted independently.
  const isAdmin = user?.role === 'admin';
  const load = () => { setLoading(true); setLoadError(null); return Promise.all([listManagedUsers(), listPlans()]).then(([accounts, currentPlans]) => { setUsers(accounts); setPlans(currentPlans); }).catch(setLoadError).finally(() => setLoading(false)); };
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin]);
  const visible = useMemo(() => users.filter((account) => {
    const matchesStatus = filter === 'all' || (filter === 'enabled' ? account.enabled : !account.enabled);
    const query = search.trim().toLocaleLowerCase();
    return matchesStatus && (!query || [account.name, account.nameTh, account.username, account.employeeId].some((value) => value?.toLocaleLowerCase().includes(query)));
  }), [users, search, filter]);
  if (user?.role !== 'admin') return <div className="panel empty"><div className="empty-title">{t('forbiddenError', { ns: 'common' })}</div></div>;

  async function save(payload: CreateUserRequest | UpdateUserRequest) {
    if (editing) {
      setPendingEdit(createPendingEdit(editing, payload as UpdateUserRequest));
      return;
    }
    const result = await createManagedUser(payload as CreateUserRequest);
    setInitialPassword(result.initialPassword);
    toast.success(t('userCreated'));
    setOpen(false); setEditing(null);
    void load();
  }
  async function confirmEdit() {
    if (!pendingEdit) return;
    setBusyId(pendingEdit.account.id);
    try {
      await updateManagedUser(pendingEdit.account.id, pendingEdit.payload);
      toast.success(t('userSaved'));
      setPendingEdit(null);
      setOpen(false);
      setEditing(null);
      await load();
    } catch (failure) { toast.error(errorMessage(failure)); }
    finally { setBusyId(null); }
  }
  async function toggle(account: ManagedUser) {
    setBusyId(account.id);
    try {
      await updateManagedUser(account.id, { enabled: !account.enabled });
      toast.success(t('userSaved')); await load();
    } catch (failure) { toast.error(errorMessage(failure)); }
    finally { setBusyId(null); setConfirmAction(null); }
  }
  async function reset(account: ManagedUser) {
    setBusyId(account.id);
    try {
      const result = await resetManagedPassword(account.id);
      setConfirmAction(null);
      setInitialPassword(result.initialPassword);
      await load();
    } catch (failure) { toast.error(errorMessage(failure)); }
    finally { setBusyId(null); setConfirmAction(null); }
  }
  async function copyPassword() {
    if (!initialPassword) return;
    try { await navigator.clipboard.writeText(initialPassword); toast.success(t('userPasswordCopied')); }
    catch { toast.error(t('userCopyFailed')); }
  }
  const pendingEditNames = pendingEdit ? editConfirmationNames(pendingEdit) : null;
  return <div><header className="page-head"><div><div className="eyebrow">{t('userEyebrow')}</div><h1 className="page-title">{t('userTitle')}</h1><p className="page-desc">{t('userDescription')}</p></div><button className="btn btn-primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} />{t('userCreate')}</button></header><div className="panel toolbar account-toolbar"><input className="input" type="search" aria-label={t('userSearch')} placeholder={t('userSearch')} value={search} onChange={(event) => setSearch(event.target.value)} /><select className="select" aria-label={t('userFilter')} value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">{t('all', { ns: 'common' })}</option><option value="enabled">{t('enabled', { ns: 'common' })}</option><option value="disabled">{t('disabled', { ns: 'common' })}</option></select><span className="toolbar-count">{t('totalCount', { ns: 'common', count: formatNumber(visible.length, language) })}</span></div>{loading ? <div className="panel empty"><span className="spinner" />{t('loading', { ns: 'common' })}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={() => void load()}>{t('retry', { ns: 'common' })}</button></div> : visible.length ? <div className="data-list">{visible.map((account) => <article className="panel data-card" key={account.id}><div className={`status-line ${account.enabled ? 'green' : 'amber'}`} /><div className="card-main"><div className="card-tags"><span className={`badge ${account.enabled ? 'badge-green' : 'badge-gray'}`}>{t(account.enabled ? 'enabled' : 'disabled', { ns: 'common' })}</span><span className="badge badge-blue">{t(account.role === 'admin' ? 'roleAdmin' : 'roleInspector', { ns: 'common' })}</span>{account.mustChangePassword ? <span className="badge badge-amber">{t('userMustChange')}</span> : null}</div><div className="card-title card-title-spaced break-words">{field(account.name, account.nameTh)}</div><div className="card-meta break-words"><span>{t('username')}: {account.username}</span><span>{t('userEmployeeId')}: {account.employeeId}</span><span>{t('userPlanBindings', { count: formatNumber(plans.filter((plan) => plan.executorId === account.id).length, language) })}</span></div></div><div className="account-actions"><button className="btn btn-ghost btn-sm" disabled={busyId !== null} onClick={() => { setEditing(account); setOpen(true); }}><Pencil size={14} />{t('edit', { ns: 'common' })}</button><button className="btn btn-ghost btn-sm" disabled={busyId !== null} onClick={() => setConfirmAction({ kind: 'toggle', account })}><Power size={14} />{t(account.enabled ? 'disable' : 'enable', { ns: 'common' })}</button><button className="btn btn-soft btn-sm" disabled={busyId !== null} onClick={() => setConfirmAction({ kind: 'reset', account })}><RotateCcw size={14} />{t('userResetPassword')}</button></div></article>)}</div> : <div className="panel empty"><div className="empty-icon"><Users size={23} /></div><div className="empty-title">{t('userEmptyTitle')}</div><p>{t('userEmptyDescription')}</p></div>}<p className="page-desc">{t('userAssignmentHelp')}</p><Modal open={confirmAction !== null} title={confirmAction?.kind === 'reset' ? t('userResetPassword') : t(confirmAction?.account.enabled ? 'disable' : 'enable', { ns: 'common' })} busy={busyId !== null} onClose={() => setConfirmAction(null)}><p className="modal-desc">{t(confirmAction?.kind === 'reset' ? 'userResetConfirm' : confirmAction?.account.enabled ? 'userDisableConfirm' : 'userEnableConfirm', { name: field(confirmAction?.account.name, confirmAction?.account.nameTh) })}</p><LanguageSwitcher /><div className="modal-actions account-actions"><button className="btn btn-ghost" disabled={busyId !== null} onClick={() => setConfirmAction(null)}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busyId !== null} onClick={() => { if (confirmAction) void (confirmAction.kind === 'reset' ? reset(confirmAction.account) : toggle(confirmAction.account)); }}>{t('confirmSubmit', { ns: 'common' })}</button></div></Modal><UserFormDialog open={open} initial={editing} onClose={() => setOpen(false)} onSave={save} /><Modal open={pendingEdit !== null} title={t('userEdit')} busy={busyId !== null} onClose={() => setPendingEdit(null)}><p className="modal-desc">{t('userEditConfirm', { name: field(pendingEditNames?.name, pendingEditNames?.nameTh) })}</p><LanguageSwitcher /><div className="modal-actions account-actions"><button className="btn btn-ghost" disabled={busyId !== null} onClick={() => setPendingEdit(null)}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" disabled={busyId !== null} onClick={() => void confirmEdit()}>{t('confirmSubmit', { ns: 'common' })}</button></div></Modal><Modal open={initialPassword !== null} title={t('userTemporaryPassword')} onClose={() => setInitialPassword(null)}><p className="modal-desc">{t('userTemporaryHelp')}</p><output className="account-secret" aria-label={t('userTemporaryPassword')}>{initialPassword}</output><LanguageSwitcher /><div className="modal-actions account-actions"><button className="btn btn-ghost" onClick={() => setInitialPassword(null)}>{t('close', { ns: 'common' })}</button><button className="btn btn-primary" onClick={() => void copyPassword()}><Copy size={16} />{t('userCopyPassword')}</button></div></Modal></div>;
}
