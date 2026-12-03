import { useEffect, useState, type FormEvent } from 'react';
import { BellRing, Send, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@client/src/app/auth';
import { errorMessage } from '@client/src/api/http';
import { getReminderSettings, saveReminderSettings, sendReminderTest, type ReminderSettings } from '@client/src/api/reminder-settings';

export default function ReminderSettingsPage() {
  const { user } = useAuth();
  const { t } = useTranslation(['ui', 'common']);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [publicUrl, setPublicUrl] = useState('');
  const [webhook, setWebhook] = useState('');
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setLoading(true);
    getReminderSettings().then((result) => {
      if (!active) return;
      setSettings(result);
      setEnabled(result.enabled);
      setPublicUrl(result.publicUrl ?? '');
      setError(null);
    }).catch((failure) => { if (active) setError(failure); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAdmin]);

  if (!isAdmin) return <div className="panel empty"><div className="empty-title">{t('forbiddenError', { ns: 'common' })}</div></div>;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await saveReminderSettings({ enabled, publicUrl, ...(webhook.trim() ? { webhook: webhook.trim() } : {}) });
      setSettings(result);
      setEnabled(result.enabled);
      setPublicUrl(result.publicUrl ?? '');
      setWebhook('');
      setDirty(false);
      toast.success(t('reminderSettingsSaved'));
    } catch (failure) { setError(failure); toast.error(errorMessage(failure)); }
    finally { setBusy(false); }
  }

  async function sendTest() {
    setTesting(true);
    setError(null);
    try { await sendReminderTest(); toast.success(t('reminderTestSent')); }
    catch (failure) { setError(failure); toast.error(errorMessage(failure)); }
    finally { setTesting(false); }
  }

  return <div className="max-w-4xl mx-auto">
    <header className="page-head"><div><div className="eyebrow">{t('reminderSettingsEyebrow')}</div><h1 className="page-title">{t('reminderSettingsTitle')}</h1><p className="page-desc">{t('reminderSettingsDescription')}</p></div></header>
    {loading ? <div className="panel empty"><span className="spinner" />{t('loading', { ns: 'common' })}</div> : error && !settings ? <div className="panel empty"><div className="empty-title">{errorMessage(error)}</div></div> : <div className="grid gap-4">
      <section className="panel p-4 grid gap-4" aria-label={t('reminderSettingsTitle')}>
        <div className="flex flex-wrap gap-2 items-center"><BellRing size={18} aria-hidden="true" /><h2 className="text-base font-medium">{t('reminderStatus')}</h2><span className={`badge ${settings?.enabled ? 'badge-green' : 'badge-gray'}`}>{t(settings?.enabled ? 'enabled' : 'disabled', { ns: 'common' })}</span><span className="text-xs text-muted-foreground">{t(`reminderSource${settings?.source === 'page' ? 'Page' : settings?.source === 'environment' ? 'Environment' : 'None'}`)}</span></div>
        <p className="text-xs text-muted-foreground">{t(settings?.webhookConfigured ? 'reminderWebhookSaved' : 'reminderWebhookMissing')}</p>
        <form className="grid gap-4" onSubmit={(event) => void save(event)}>
          <div className="field"><label htmlFor="reminder-webhook">{t('reminderWebhook')}</label><input id="reminder-webhook" className="input" type="password" autoComplete="off" value={webhook} placeholder={settings?.webhookConfigured ? t('reminderWebhookKeep') : t('reminderWebhookPlaceholder')} onChange={(event) => { setWebhook(event.target.value); setDirty(true); }} /><p className="text-xs text-muted-foreground">{t('reminderWebhookHelp')}</p></div>
          <div className="field"><label htmlFor="reminder-public-url">{t('reminderPublicUrl')}</label><input id="reminder-public-url" className="input" type="url" autoComplete="url" value={publicUrl} placeholder={t('reminderUrlPlaceholder')} onChange={(event) => { setPublicUrl(event.target.value); setDirty(true); }} /><p className="text-xs text-muted-foreground">{t('reminderPublicUrlHelp')}</p></div>
          <label className="flex items-center gap-2 text-sm min-h-9"><input type="checkbox" checked={enabled} onChange={(event) => { setEnabled(event.target.checked); setDirty(true); }} />{t('reminderEnabled')}</label>
          {error ? <p role="alert" className="form-error break-words">{errorMessage(error)}</p> : null}
          <div className="flex flex-col md:flex-row gap-2"><button className="btn btn-primary" type="submit" disabled={busy || testing}><ShieldCheck size={16} />{t(busy ? 'reminderSaving' : 'reminderSave')}</button><button className="btn btn-ghost" type="button" disabled={busy || testing || dirty || !settings?.configured} onClick={() => void sendTest()}><Send size={16} />{t(testing ? 'reminderTesting' : 'reminderSendTest')}</button></div>
          <p className="text-xs text-muted-foreground">{t('reminderTestHelp')}</p>
        </form>
      </section>
    </div>}
  </div>;
}
