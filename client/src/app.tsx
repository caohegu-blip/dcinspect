import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Layout from './components/Layout';
import LoginPage from './pages/Login';
import TasksPage from './pages/Tasks';
import TaskExecutePage from './pages/TaskExecute';
import ExceptionsPage from './pages/Exceptions';
import StatsPage from './pages/Stats';
import RoomsPage from './pages/Rooms';
import CheckItemsPage from './pages/CheckItems';
import TemplatesPage from './pages/Templates';
import PlansPage from './pages/Plans';
import NotFoundPage from './pages/NotFound';
import { useAuth } from './app/auth';

function RequireLogin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useTranslation('ui');
  if (loading) return <div className="app-loading"><span className="spinner" />{t('verifyingSession')}</div>;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}
export default function AppRoutes() { return <Routes><Route path="/login" element={<LoginPage />} /><Route element={<RequireLogin><Layout /></RequireLogin>}><Route index element={<Navigate to="/tasks" replace />} /><Route path="tasks" element={<TasksPage />} /><Route path="tasks/:id/execute" element={<TaskExecutePage />} /><Route path="exceptions" element={<ExceptionsPage />} /><Route path="stats" element={<StatsPage />} /><Route path="rooms" element={<RoomsPage />} /><Route path="items" element={<CheckItemsPage />} /><Route path="templates" element={<TemplatesPage />} /><Route path="plans" element={<PlansPage />} /></Route><Route path="*" element={<NotFoundPage />} /></Routes>; }
