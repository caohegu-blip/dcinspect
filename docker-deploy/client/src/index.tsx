import { createRoot } from 'react-dom/client';
import { i18nReady } from './i18n';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { useTranslation } from 'react-i18next';
import AppRoutes from './app';
import { AuthProvider } from './app/auth';
import { Toaster } from 'sonner';
import './index.css';

function ErrorPage({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  const { t } = useTranslation('ui');
  console.error('Application render error', error);
  return <div className="content"><div className="panel panel-pad"><div className="eyebrow">{t('errorEyebrow')}</div><h1 className="page-title">{t('errorTitle')}</h1><p className="page-desc">{t('errorDescription')}</p><button className="btn btn-primary error-reload" onClick={resetErrorBoundary}>{t('reload')}</button></div></div>;
}
function MainApp() { return <BrowserRouter><AuthProvider><ErrorBoundary fallbackRender={({ error, resetErrorBoundary }) => <ErrorPage error={error as Error} resetErrorBoundary={resetErrorBoundary} />}><AppRoutes /><Toaster richColors position="top-center" /></ErrorBoundary></AuthProvider></BrowserRouter>; }
i18nReady.then(() => createRoot(document.getElementById('root')!).render(<MainApp />));
