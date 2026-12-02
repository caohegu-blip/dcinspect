import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Clock3, RefreshCw, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { getStats } from '@client/src/api/stats';
import { errorMessage } from '@client/src/api/http';
import { useLocalizedField } from '@client/src/hooks/use-localized-field';
import { formatCompactDate, formatDate, formatNumber } from '@client/src/utils/format-locale';
import type { StatsResponse } from '@shared/api.interface';

function Kpi({ label, value, note, icon: Icon, tone }: { label: string; value: string; note: string; icon: typeof Clock3; tone: string }) {
  return <div className="panel kpi"><div className="kpi-top"><span className="kpi-label">{label}</span><span className="kpi-icon" style={{ color: tone }}><Icon size={16} /></span></div><div className="kpi-value">{value}</div><div className="kpi-note">{note}</div></div>;
}

export default function StatsPage() {
  const { t } = useTranslation(['ui', 'common']);
  const { field, language } = useLocalizedField();
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const load = () => {
    setLoading(true);
    setLoadError(null);
    getStats().then(setStats).catch((requestError) => { setLoadError(requestError); toast.error(errorMessage(requestError)); }).finally(() => setLoading(false));
  };
  useEffect(load, []);
  const overview = stats?.overview;
  const trend = stats?.trend7 ?? [];
  const rooms = stats?.byRoom ?? [];
  const max = Math.max(1, ...trend.map((point) => point.tasks));
  const number = (value: number, options?: Intl.NumberFormatOptions) => formatNumber(value, language, options);

  return <div>
    <header className="page-head"><div><div className="eyebrow">{t('statsEyebrow')}</div><h1 className="page-title">{t('statsTitle')}</h1><p className="page-desc">{t('statsDescription')}</p></div><div className="actions"><button className="btn btn-ghost" onClick={load}><RefreshCw size={15} />{t('statsRefresh')}</button></div></header>
    {loading ? <div className="panel empty">{t('statsLoading')}</div> : loadError ? <div className="panel empty"><div className="empty-title">{errorMessage(loadError)}</div><button className="btn btn-primary empty-action" onClick={load}>{t('retry', { ns: 'common' })}</button></div> : !overview ? <div className="panel empty">{t('statsNoData')}</div> : <>
      <div className="kpi-grid kpi-spacing"><Kpi label={t('statsCompletionRate')} value={`${number(overview.completionRate, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`} note={t('statsSubmitted', { completed: number(overview.completedTasks), total: number(overview.totalTasks) })} icon={CheckCircle2} tone="#159570" /><Kpi label={t('statsOnTimeRate')} value={`${number(overview.onTimeRate, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`} note={t('statsOnTimeNote', { count: number(overview.onTimeTasks) })} icon={Timer} tone="#2563eb" /><Kpi label={t('statsOpenExceptions')} value={number(overview.totalExceptions - overview.closedExceptions)} note={t('statsExceptionTotal', { count: number(overview.totalExceptions) })} icon={AlertTriangle} tone="#d9485f" /><Kpi label={t('statsAverageHandle')} value={t('hours', { ns: 'common', count: number(overview.avgHandleHours, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })} note={t('statsClosureRate', { rate: number(overview.closureRate, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })} icon={Clock3} tone="#bd7100" /></div>
      <div className="grid-two"><section className="panel chart-box"><div className="chart-title">{t('statsSevenDays')}</div><div className="chart-bars">{trend.map((point) => <div className="bar-col" key={point.date}><div className="bar" style={{ height: `${Math.max(4, point.tasks / max * 100)}%` }} title={t('statsBarTitle', { date: formatDate(point.date, language), count: number(point.tasks) })} /><span className="bar-label">{formatCompactDate(point.date, language)}</span></div>)}</div></section><section className="panel chart-box"><div className="chart-title">{t('statsRoomDistribution')}</div>{rooms.length ? <div className="data-list chart-list">{rooms.map((room) => <div key={room.roomId ?? `legacy:${room.roomName}:${room.roomNameTh ?? ''}`} className="room-stat"><div><strong>{field(room.roomName, room.roomNameTh)}</strong><div>{t('statsRoomDetail', { completed: number(room.completed), tasks: number(room.tasks), exceptions: number(room.exceptions) })}</div></div><span className={`badge ${room.exceptions ? 'badge-red' : 'badge-green'}`}>{room.exceptions ? t('statsRoomException', { count: number(room.exceptions) }) : t('stable', { ns: 'common' })}</span></div>)}</div> : <div className="empty">{t('statsNoRoomData')}</div>}</section></div>
    </>}
  </div>;
}
