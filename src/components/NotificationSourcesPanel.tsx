import { Fragment, useCallback, useEffect, useState } from 'react';
import { notificationsApi } from '../api/endpoints';
import { processedByLabelKey } from '../api/processedBy';
import type { NotificationResponse, NotificationSource, NotificationSourceStatus } from '../api/types';
import { useLocale } from '../i18n/LocaleContext';
import { formatJson } from '../utils/formatJson';
import { Pagination } from './Pagination';
import { SkeletonTableRows } from './Skeleton';
import { Tabs, type TabItem } from './Tabs';

const PAGE_SIZE = 20;
const SOURCES: NotificationSource[] = ['local', 'lambda-local', 'lambda'];

const SOURCE_LABEL_KEY: Record<NotificationSource, string> = {
  local: 'notifSources.tab.local',
  'lambda-local': 'notifSources.tab.lambdaLocal',
  lambda: 'notifSources.tab.lambda',
};

// reason code -> the segment used in the translation keys
const REASON_KEY: Record<string, string> = {
  'not-configured': 'notConfigured',
  unreachable: 'unreachable',
  'access-denied': 'accessDenied',
  'table-missing': 'tableMissing',
  error: 'error',
};

const SOURCE_KEY: Record<NotificationSource, string> = { local: 'local', 'lambda-local': 'lambdaLocal', lambda: 'lambda' };

interface Props {
  source: NotificationSource | null;
  onSourceChange: (source: NotificationSource) => void;
}

// The notifications, one tab per place they are processed and stored (the admin screen lists each separately). A tab whose source
// cannot be read says why and what to check instead of showing an empty table. Which tab receives NEW notifications is set in
// Helm (global.notifications.processor and lambdaTarget); what can be listed does not depend on it.
export function NotificationSourcesPanel({ source, onSourceChange }: Props) {
  const { t } = useLocale();
  const [statuses, setStatuses] = useState<NotificationSourceStatus[] | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [rows, setRows] = useState<NotificationResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadStatuses = useCallback(() => {
    setStatusError(null);
    notificationsApi
      .adminSources()
      .then((list) => {
        setStatuses(list);
        // With no tab chosen yet, open the one receiving new notifications, else the first that can be listed.
        if (!source) {
          const pick =
            list.find((s) => s.state === 'available' && s.processing) ?? list.find((s) => s.state === 'available') ?? list[0];
          if (pick) onSourceChange(pick.source);
        }
      })
      .catch((e: Error) => setStatusError(e.message));
  }, [source, onSourceChange]);

  useEffect(loadStatuses, []); // eslint-disable-line react-hooks/exhaustive-deps

  const current = statuses?.find((s) => s.source === source) ?? null;

  const loadRows = useCallback(() => {
    if (!source || current?.state !== 'available') return;
    setLoading(true);
    setReadError(null);
    notificationsApi
      .adminBySource(source, { page, pageSize: PAGE_SIZE, type: typeFilter, status: statusFilter, from, to })
      .then((result) => {
        setRows(result.items);
        setTotal(result.totalCount);
      })
      .catch((e: Error) => setReadError(e.message))
      .finally(() => setLoading(false));
  }, [source, current?.state, page, typeFilter, statusFilter, from, to]);

  useEffect(loadRows, [loadRows]);

  function reload() {
    loadStatuses();
    loadRows();
  }

  if (statusError) {
    return (
      <div className="notice notice-error" role="alert">
        <p>{t('notifSources.statusError')}</p>
        <p className="muted">{statusError}</p>
        <button type="button" className="icon-btn" onClick={loadStatuses}>
          {t('notifSources.retry')}
        </button>
      </div>
    );
  }

  const tabs: TabItem[] = SOURCES.map((s) => {
    const st = statuses?.find((x) => x.source === s);
    const dot = !st ? 'unknown' : st.state === 'available' ? 'ok' : st.state === 'disabled' ? 'off' : 'down';
    return {
      id: s,
      title: st ? t(`notifSources.state.${st.state}`) : undefined,
      label: (
        <>
          <span className={`status-dot status-dot-${dot}`} aria-hidden="true" />
          {t(SOURCE_LABEL_KEY[s])}
        </>
      ),
    };
  });

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <Tabs items={tabs} active={source ?? ''} onChange={(id) => { onSourceChange(id as NotificationSource); setPage(1); setExpandedId(null); }} ariaLabel={t('notifSources.tabsLabel')} level="sub" />

      {!statuses || !current ? (
        <table aria-busy="true" aria-label={t('adminEvents.loading')}>
          <SkeletonTableRows rows={6} columns={5} />
        </table>
      ) : current.state !== 'available' ? (
        <UnavailableNotice status={current} onRetry={reload} />
      ) : (
        <>
          {!current.processing && <p className="notice notice-info">{t('notifSources.notProcessing')}</p>}
          <div className="card filter-bar">
            <div className="field">
              <label>{t('notifSources.filterType')}</label>
              <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
                <option value="">{t('adminEvents.all')}</option>
                <option value="Welcome">Welcome</option>
                <option value="PurchaseConfirmation">PurchaseConfirmation</option>
                <option value="PaymentFailed">PaymentFailed</option>
              </select>
            </div>
            <div className="field">
              <label>{t('notifSources.filterStatus')}</label>
              <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                <option value="">{t('adminEvents.all')}</option>
                <option value="Sent">Sent</option>
                <option value="Failed">Failed</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
            <div className="field">
              <label>{t('adminEvents.filterFrom')}</label>
              <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
            </div>
            <div className="field">
              <label>{t('adminEvents.filterTo')}</label>
              <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
            </div>
            <button type="button" className="icon-btn" onClick={reload}>
              {t('filters.refresh')}
            </button>
          </div>

          {readError ? (
            <div className="notice notice-error" role="alert">
              <p>{t('notifSources.readError')}</p>
              <p className="muted">{readError}</p>
              <button type="button" className="icon-btn" onClick={reload}>{t('notifSources.retry')}</button>
            </div>
          ) : loading ? (
            <table aria-busy="true" aria-label={t('adminEvents.loading')}>
              <SkeletonTableRows rows={6} columns={5} />
            </table>
          ) : rows.length === 0 ? (
            <p className="empty-state">{t('notifSources.empty')}</p>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>{t('adminEvents.colSource')}</th>
                    <th>{t('adminEvents.colLabel')}</th>
                    <th>{t('notifSources.colRecipient')}</th>
                    <th>{t('notifSources.colStatus')}</th>
                    <th>{t('adminEvents.colTimestamp')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((n) => (
                    <Fragment key={n.id}>
                      <tr className="clickable" onClick={() => setExpandedId(expandedId === n.id ? null : n.id)}>
                        <td>
                          <span className={`badge source-${n.origin}`}>{n.origin}</span>
                        </td>
                        <td>
                          {n.type}{' '}
                          <span className={`badge processed-${n.source}`} title={t('adminEvents.processedByHint')}>
                            {t(processedByLabelKey(n.source))}
                          </span>
                        </td>
                        <td>{n.recipient}</td>
                        <td>
                          <span className={`badge ${n.status.toLowerCase()}`}>{n.status}</span>
                        </td>
                        <td>{new Date(n.createdAtUtc).toLocaleString()}</td>
                      </tr>
                      {expandedId === n.id && (
                        <tr>
                          <td colSpan={5}>
                            <p className="muted">"{n.subject}"</p>
                            <pre className="payload">{formatJson(n.providerResponsePayload ?? n.body)}</pre>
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
        </>
      )}
    </div>
  );
}

// Why a source cannot be listed and what to check, by reason code and source (texts in translations.ts).
function UnavailableNotice({ status, onRetry }: { status: NotificationSourceStatus; onRetry: () => void }) {
  const { t } = useLocale();
  const reason = REASON_KEY[status.reason ?? 'error'] ?? 'error';
  const key = `notifSources.${reason}.${SOURCE_KEY[status.source]}`;
  const text = t(key);
  return (
    <div className={`notice ${status.state === 'disabled' ? 'notice-info' : 'notice-error'}`} role="status">
      <p className="notice-title">{t(`notifSources.${reason}.title`)}</p>
      <p>{text === key ? t('notifSources.error.generic') : text}</p>
      {status.detail && (
        <p className="muted">
          {t('notifSources.detail')}: <code>{status.detail}</code>
        </p>
      )}
      <button type="button" className="icon-btn" onClick={onRetry}>
        {t('notifSources.retry')}
      </button>
    </div>
  );
}
