import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ordersApi, paymentsApi, usersApi } from '../api/endpoints';
import type { NotificationSource, OrderEventResponse, PaymentResponse, UserEventResponse } from '../api/types';
import { FilterActions } from '../components/FilterActions';
import { AdminEventsIcon, ArrowLeftIcon } from '../components/NavIcons';
import { Pagination } from '../components/Pagination';
import { SkeletonTableRows } from '../components/Skeleton';
import { useLocale } from '../i18n/LocaleContext';
import { formatJson } from '../utils/formatJson';
import { NotificationSourcesPanel } from '../components/NotificationSourcesPanel';
import { Tabs } from '../components/Tabs';

const PAGE_SIZE = 20;

type Source = 'users-api' | 'orders-api' | 'payments-api';

interface UnifiedRow {
  id: string;
  source: Source;
  label: string;
  timestamp: string;
  payload: string;
}

// The general events: composed at the view layer from three independent admin endpoints — never a cross-schema join. Each
// service owns and returns only its own data. The notifications are on their own tab (NotificationSourcesPanel).
function GeneralEventsTab() {
  const [rows, setRows] = useState<UnifiedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<'all' | Source>('all');
  const [labelFilter, setLabelFilter] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const { t } = useLocale();

  function fetchEvents() {
    Promise.allSettled([
      usersApi.adminAllUserEvents(),
      ordersApi.adminAllOrderEvents(),
      paymentsApi.adminAllPayments(),
    ]).then(([usersResult, ordersResult, paymentsResult]) => {
      const unified: UnifiedRow[] = [];

      if (usersResult.status === 'fulfilled') {
        unified.push(
          ...usersResult.value.items.map((e: UserEventResponse) => ({
            id: `users-${e.id}`,
            source: 'users-api' as const,
            label: e.eventType,
            timestamp: e.occurredAtUtc,
            payload: e.payload,
          })),
        );
      }
      if (ordersResult.status === 'fulfilled') {
        unified.push(
          ...ordersResult.value.items.map((e: OrderEventResponse) => ({
            id: `orders-${e.id}`,
            source: 'orders-api' as const,
            label: e.eventType,
            timestamp: e.occurredAtUtc,
            payload: e.payload,
          })),
        );
      }
      if (paymentsResult.status === 'fulfilled') {
        unified.push(
          ...paymentsResult.value.items.map((p: PaymentResponse) => ({
            id: `payments-${p.id}`,
            source: 'payments-api' as const,
            label: `Payment${p.status}`,
            timestamp: p.processedAtUtc,
            payload: p.responsePayload,
          })),
        );
      }
      unified.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setRows(unified);
      setLoading(false);
    });
  }

  useEffect(fetchEvents, []);

  function clearFilters() {
    setSourceFilter('all');
    setLabelFilter('all');
    setFrom('');
    setTo('');
    setPage(1);
  }

  const labels = useMemo(() => Array.from(new Set(rows.map((r) => r.label))).sort(), [rows]);

  const filtered = rows.filter((r) => {
    if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
    if (labelFilter !== 'all' && r.label !== labelFilter) return false;
    if (from && new Date(r.timestamp) < new Date(from)) return false;
    if (to && new Date(r.timestamp) > new Date(to)) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <div className="filter-actions-row">
        <FilterActions onClear={clearFilters} onRefresh={fetchEvents} />
      </div>

      <div className="card filter-bar">
        <div className="field">
          <label>{t('adminEvents.filterSource')}</label>
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value as 'all' | Source);
              setPage(1);
            }}
          >
            <option value="all">{t('adminEvents.all')}</option>
            <option value="users-api">users-api</option>
            <option value="orders-api">orders-api</option>
            <option value="payments-api">payments-api</option>
          </select>
        </div>
        <div className="field">
          <label>{t('adminEvents.filterLabel')}</label>
          <select
            value={labelFilter}
            onChange={(e) => {
              setLabelFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">{t('adminEvents.all')}</option>
            {labels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{t('adminEvents.filterFrom')}</label>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="field">
          <label>{t('adminEvents.filterTo')}</label>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {loading ? (
        <table aria-busy="true" aria-label={t('adminEvents.loading')}>
          <thead>
            <tr>
              <th>{t('adminEvents.colSource')}</th>
              <th>{t('adminEvents.colLabel')}</th>
              <th>{t('adminEvents.colTimestamp')}</th>
            </tr>
          </thead>
          <SkeletonTableRows rows={8} columns={3} />
        </table>
      ) : filtered.length === 0 ? (
        <p className="empty-state">{t('adminEvents.empty')}</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>{t('adminEvents.colSource')}</th>
                <th>{t('adminEvents.colLabel')}</th>
                <th>{t('adminEvents.colTimestamp')}</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((row) => (
                <Fragment key={row.id}>
                  <tr className="clickable" onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}>
                    <td>
                      <span className={`badge source-${row.source}`}>{row.source}</span>
                    </td>
                    <td>{row.label}</td>
                    <td>{new Date(row.timestamp).toLocaleString()}</td>
                  </tr>
                  {expandedId === row.id && (
                    <tr>
                      <td colSpan={3}>
                        <pre className="payload">{formatJson(row.payload)}</pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

const SOURCES: NotificationSource[] = ['local', 'lambda-local', 'lambda'];

// Two tabs: the services' general events, and the notifications (one sub-tab per place they are processed and stored). Tab and
// sub-tab live in the URL, so a link opens the same view: /admin/events?tab=notifications&source=lambda.
export function AdminEventsPage() {
  const { t } = useLocale();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'notifications' ? 'notifications' : 'general';
  const sourceParam = params.get('source');
  const source = SOURCES.includes(sourceParam as NotificationSource) ? (sourceParam as NotificationSource) : null;

  function update(next: Record<string, string | null>) {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value === null) merged.delete(key);
      else merged.set(key, value);
    }
    setParams(merged, { replace: true });
  }

  return (
    <div>
      <div className="page-title-row">
        <h1 className="page-title">
          <Link to="/catalog" className="page-title-back" aria-label={t('common.backToCatalog')} title={t('common.backToCatalog')}>
            <ArrowLeftIcon size={20} />
          </Link>
          <AdminEventsIcon size={26} />
          {t('adminEvents.title')}
        </h1>
      </div>
      <p className="muted">{t('adminEvents.subtitle')}</p>

      <Tabs
        items={[
          { id: 'general', label: t('adminEvents.tabGeneral') },
          { id: 'notifications', label: t('adminEvents.tabNotifications') },
        ]}
        active={tab}
        onChange={(id) => update({ tab: id === 'general' ? null : id })}
        ariaLabel={t('adminEvents.tabsLabel')}
      />

      {tab === 'general' ? (
        <GeneralEventsTab />
      ) : (
        <NotificationSourcesPanel source={source} onSourceChange={(s) => update({ tab: 'notifications', source: s })} />
      )}
    </div>
  );
}
