import { createRoot } from 'react-dom/client';
import { i18nReady } from './i18n';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import AppRoutes from './app';
import { AuthProvider } from './app/auth';
import { Toaster } from 'sonner';
import './index.css';

function ErrorPage({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) { return <div className="content"><div className="panel panel-pad"><div className="eyebrow">Application Error</div><h1 className="page-title">页面加载失败</h1><p className="page-desc">{error.message}</p><button className="btn btn-primary" onClick={resetErrorBoundary} style={{ marginTop: 18 }}>重新加载</button></div></div>; }
function MainApp() { return <BrowserRouter><AuthProvider><ErrorBoundary fallbackRender={({ error, resetErrorBoundary }) => <ErrorPage error={error as Error} resetErrorBoundary={resetErrorBoundary} />}><AppRoutes /><Toaster richColors position="top-center" /></ErrorBoundary></AuthProvider></BrowserRouter>; }
i18nReady.then(() => createRoot(document.getElementById('root')!).render(<MainApp />));
