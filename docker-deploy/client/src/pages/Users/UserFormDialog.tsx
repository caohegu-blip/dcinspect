import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@client/src/components/Modal';
import { LanguageSwitcher } from '@client/src/components/LanguageSwitcher';
import { errorMessage, localizedError } from '@client/src/api/http';
import { bilingualPriorityClass } from '@client/src/utils/format-locale';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import type { CreateUserRequest, ManagedUser, UpdateUserRequest } from '@shared/api.interface';

type UserFormValidationKey = 'userFieldsRequired' | 'userIdentifierInvalid';

export function userFormValidationKey(form: CreateUserRequest, initial: ManagedUser | null): UserFormValidationKey | null {
  const requiresThaiName = !initial || Boolean(initial.nameTh?.trim());
  if (!form.name.trim() || (requiresThaiName && !form.nameTh.trim()) || !form.employeeId.trim() || (!initial && !form.username.trim())) {
    return 'userFieldsRequired';
  }
  if (!/^[A-Za-z0-9._-]+$/.test(form.username) || !/^[A-Za-z0-9._-]+$/.test(form.employeeId)) {
    return 'userIdentifierInvalid';
  }
  return null;
}

export function buildUserSavePayload(form: CreateUserRequest, initial: ManagedUser | null): CreateUserRequest | UpdateUserRequest {
  if (!initial) {
    return {
      username: form.username.trim(),
      employeeId: form.employeeId.trim(),
      name: form.name.trim(),
      nameTh: form.nameTh.trim(),
      role: form.role,
    };
  }
  return {
    employeeId: form.employeeId.trim(),
    name: form.name.trim(),
    ...(form.nameTh.trim() ? { nameTh: form.nameTh.trim() } : {}),
    role: form.role,
  };
}

export default function UserFormDialog({ open, initial, onClose, onSave }: {
  open: boolean; initial: ManagedUser | null; onClose: () => void;
  onSave: (payload: CreateUserRequest | UpdateUserRequest) => Promise<void>;
}) {
  const { t } = useTranslation(['ui', 'common', 'validation']);
  const { language } = useLocalizedField();
  const [form, setForm] = useState<CreateUserRequest>({ username: '', employeeId: '', name: '', nameTh: '', role: 'inspector' });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setForm({ username: initial?.username ?? '', employeeId: initial?.employeeId ?? '', name: initial?.name ?? '', nameTh: initial?.nameTh ?? '', role: initial?.role ?? 'inspector' });
      setError(null);
    }
  }, [open, initial]);
  const update = (key: keyof CreateUserRequest, value: string) => setForm((previous) => ({ ...previous, [key]: value }));
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationKey = userFormValidationKey(form, initial);
    if (validationKey) {
      setError(localizedError(validationKey, 'validation')); return;
    }
    setBusy(true); setError(null);
    try {
      await onSave(buildUserSavePayload(form, initial));
    } catch (saveError) { setError(saveError); }
    finally { setBusy(false); }
  }
  return <Modal open={open} title={t(initial ? 'userEdit' : 'userCreate')} onClose={onClose} busy={busy}><form noValidate onSubmit={(event) => void save(event)}><div className={`account-form ${bilingualPriorityClass(language)}`}><div className="field bilingual-field zh-field"><label htmlFor="user-name-zh">{t('userNameZh')}</label><input id="user-name-zh" className="input" required maxLength={100} value={form.name} onChange={(event) => update('name', event.target.value)} /></div><div className="field bilingual-field th-field"><label htmlFor="user-name-th">{t('userNameTh')}</label><input id="user-name-th" className="input" required={!initial || Boolean(initial.nameTh)} maxLength={100} value={form.nameTh} onChange={(event) => update('nameTh', event.target.value)} />{initial && !initial.nameTh?.trim() && !form.nameTh.trim() ? <small>{t('fallbackHint', { ns: 'common' })}</small> : null}</div><div className="field"><label htmlFor="user-username">{t('username')}</label><input id="user-username" className="input" required disabled={Boolean(initial)} maxLength={50} value={form.username} onChange={(event) => update('username', event.target.value)} /></div><div className="field"><label htmlFor="user-employee">{t('userEmployeeId')}</label><input id="user-employee" className="input" required maxLength={50} value={form.employeeId} onChange={(event) => update('employeeId', event.target.value)} /></div><div className="field field-full"><label htmlFor="user-role">{t('userRole')}</label><select id="user-role" className="select" value={form.role} onChange={(event) => update('role', event.target.value)}><option value="inspector">{t('roleInspector', { ns: 'common' })}</option><option value="admin">{t('roleAdmin', { ns: 'common' })}</option></select></div></div><LanguageSwitcher />{error ? <div className="form-error modal-error" role="alert">{errorMessage(error)}</div> : null}<div className="modal-actions account-actions"><button className="btn btn-ghost" type="button" disabled={busy} onClick={onClose}>{t('cancel', { ns: 'common' })}</button><button className="btn btn-primary" type="submit" disabled={busy}>{t(busy ? 'saving' : 'save', { ns: 'common' })}</button></div></form></Modal>;
}
