import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { subscriptions, tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import { InlineSearchBox } from '../../components/InlineSearch';
import LocalizedMoney from '../../components/LocalizedMoney';
import PagedState from '../../components/PagedState';
import { useToast } from '../../components/Toast';
import { FilterPagedGrid, FilterRail, FormNotice, InlineAlert, PageHeader, ReceiptCard, TierCard, pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';
import SubscribeDialog from './SubscribeDialog';
import TipModal from './TipModal';
import CreatorTierManagePage from './CreatorTierManagePage';

const SORTS = [
  { value: 'createdAt', dir: 'desc', label: 'common.sortNewest' },
  { value: 'tierName', dir: 'asc', label: 'common.sortName' },
  { value: 'price', dir: 'asc', label: 'common.sortPrice' },
];

export default function TierBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const manage = searchParams.get('manage') === '1';
  if (manage && user) {
    return (
      <>
        <PageHeader
          eyebrow={t('ux.manage')}
          title={t('social.myTiers', 'My Tiers')}
          description={t('ux.creatorFeeText')}
        />
        <CreatorTierManagePage embedded />
      </>
    );
  }
  const creatorParam = (searchParams.get('creator') || searchParams.get('creatorId') || '').replace(/^@+/, '');
  const creatorId = creatorParam === 'self' ? (user?.username || 'self') : creatorParam;
  return <TierBrowseContent creatorId={String(creatorId)} />;
}

function TierBrowseContent({ creatorId = '' }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const requestedSort = searchParams.get('sort') || 'createdAt';
  const sort = SORTS.some((entry) => entry.value === requestedSort) ? requestedSort : 'createdAt';
  const dir = searchParams.get('dir') === 'asc' ? 'asc' : 'desc';
  const [query, setQuery] = useState(q);
  const [page, setPage] = useState(1);
  const { currency, setCurrency } = useCurrency();
  const [failPayment, setFailPayment] = useState(false);

  const limit = useResponsivePageSize({
    minItemWidth: 260,
    gap: 16,
    itemHeight: 330,
    minRows: 2,
    maxRows: 4,
    min: 6,
    max: 36,
  });
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [receipt, setReceipt] = useState(null);
  const [tipTarget, setTipTarget] = useState(null);
  const [pendingTier, setPendingTier] = useState(null);

  const userId = user?.id;
  const isAuthed = Boolean(user);
  const canAct = user?.accountStatus === 'active';

  useEffect(() => { setQuery(q); }, [q]);
  useEffect(() => { setPage(1); }, [q, creatorId, sort, dir]);

  const listLoaders = useMemo(() => ({
    list: (params, { signal }) => tiers.list(params, { signal }),
  }), []);
  const listParams = useMemo(() => ({
    list: {
      ...(creatorId ? { creator: creatorId } : {}),
      ...(q ? { q } : {}),
      sort,
      dir,
      limit,
      ...(page > 1 ? { page } : {}),
    },
  }), [creatorId, q, sort, dir, page, limit]);
  const { sections: listSections, retry: retryList, loadAll: loadListAll } = useAsyncSections(listLoaders, listParams, { formatError: errorMessage });

  const rows = pagedRows(listSections.list.data);
  const meta = pagedMeta(listSections.list);
  const activeSort = SORTS.find((entry) => entry.value === sort && entry.dir === dir)?.value || 'createdAt';

  // Group tiers under their owning creator so the browse view reflects each
  // creator's own tier line-up instead of one undifferentiated list.
  const tierGroups = useMemo(() => {
    const groups = new Map();
    rows.forEach((tier) => {
      const creatorId = tier.creatorId ?? tier.creator?.id ?? 'unknown';
      if (!groups.has(creatorId)) {
        groups.set(creatorId, {
          key: String(creatorId),
          creatorId,
          creator: tier.creator || null,
          tiers: [],
        });
      }
      groups.get(creatorId).tiers.push(tier);
    });
    return [...groups.values()];
  }, [rows]);

  const accessLoaders = useMemo(() => ({
    access: async (params, { signal }) => {
      if (!params?.enabled || !Array.isArray(params.ids) || params.ids.length === 0) return { data: {} };
      const entries = await Promise.all(params.ids.map(async (id) => {
        try {
          const data = await tiers.access(id, { signal });
          const payload = data?.data !== undefined ? data.data : data;
          return [id, Boolean(payload?.hasAccess)];
        } catch (err) {
          if (err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') throw err;
          return [id, { error: true }];
        }
      }));
      return { data: Object.fromEntries(entries) };
    },
  }), []);
  const accessParams = useMemo(() => ({
    access: { enabled: isAuthed, userId, ids: rows.map((row) => row.id) },
  }), [isAuthed, userId, rows]);
  const { sections: accessSections, retry: retryAccess } = useAsyncSections(accessLoaders, accessParams, { formatError: errorMessage });
  const accessData = accessSections.access.data && !Array.isArray(accessSections.access.data) ? accessSections.access.data : {};
  const accessMap = Object.fromEntries(Object.entries(accessData).map(([id, value]) => [id, value === true || value?.hasAccess === true]));
  const accessErrorIds = Object.entries(accessData).filter(([, value]) => value?.error).map(([id]) => id);

  const applySearch = () => {
    const next = new URLSearchParams(searchParams);
    const value = query.trim();
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
    setPage(1);
  };

  const clearSearch = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setQuery('');
    setSearchParams(next, { replace: true });
    setPage(1);
  };

  const browseHref = (next = {}) => {
    const nextParams = new URLSearchParams();
    if (q) nextParams.set('q', q);
    if (creatorId) nextParams.set('creator', creatorId);
    const nextSort = next.sort ?? sort;
    const nextDir = next.dir ?? dir;
    if (nextSort !== 'createdAt') nextParams.set('sort', nextSort);
    if (nextDir !== 'desc') nextParams.set('dir', nextDir);
    const search = nextParams.toString();
    return `/tiers${search ? `?${search}` : ''}`;
  };

  const requestSubscribe = (tier) => {
    if (!canSubscribe(tier)) return;
    setMsg(''); setError(''); setErrors({});
    setPendingTier(tier);
  };

  const confirmSubscribe = async () => {
    const tier = pendingTier;
    if (!tier) return;
    setMsg(''); setError(''); setErrors({}); setReceipt(null);
    setBusyId(tier.id);
    try {
      const data = await subscriptions.create({ tierId: tier.id, currency }, { failPayment });
      const charge = data.data?.charge || null;
      setReceipt({ tierName: tier.tierName, charge, ref: charge?.ref || '', currency });
      const successMessage = t('subscriptions.subscribed');
      setMsg(successMessage);
      notify(successMessage, 'success');
      setPendingTier(null);
      loadListAll(true);
      retryAccess('access');
    } catch (err) {
      const code = errorCode(err);
      const message = code === 'PAYMENT_FAILED' ? t('subscriptions.paymentFailed')
        : code === 'SELF_SUBSCRIPTION' ? t('subscriptions.self')
          : errorMessage(err);
      setError(message);
      setErrors(fieldErrors(err));
      notify(message, 'error');
      setPendingTier(null);
    } finally {
      setBusyId(null);
    }
  };

  const canSubscribe = (tier) => isAuthed && canAct && String(tier.creatorId) !== String(userId);

  return (
    <>
      <FilterPagedGrid
        className="marketplace-layout"
        mainClassName="marketplace-main"
        filtersClassName="marketplace-filters"
        header={(
          <PageHeader
            eyebrow={t('ux.discover')}
            title={t('tiers.browseTitle')}
            description={t('ux.supportText')}
          />
        )}
        rail={(
          <FilterRail
            title={t('common.sort')}
            groups={[
              {
                key: 'sort',
                items: SORTS.map((entry) => ({
                  key: entry.value,
                  label: t(entry.label),
                  to: browseHref({ sort: entry.value, dir: entry.dir }),
                  active: activeSort === entry.value,
                })),
              },
            ]}
          />
        )}
        filters={(
          <>
            <InlineSearchBox
              label={t('tiers.searchPlaceholder')}
              value={query}
              disabled={listSections.list.loading}
              onChange={setQuery}
              onApply={applySearch}
              onClear={clearSearch}
            />
            <div className="filter-grid">
              <CurrencySelect value={currency} onChange={setCurrency} />
              {process.env.NODE_ENV !== 'production' && (
                <div className="filter-option">
                  <label className="check">
                    <input type="checkbox" checked={failPayment} onChange={(e) => setFailPayment(e.target.checked)} /> {t('checkout.forceFail')}
                  </label>
                  <p className="muted">{t('checkout.forceFailHelp')}</p>
                </div>
              )}
            </div>
            {!isAuthed && <InlineAlert tone="info">{t('ux.signInToSubscribe')}</InlineAlert>}
            <FormNotice error={error} message={msg} />
            {(errors.currency || errors.tierId) && <InlineAlert tone="error">{errors.currency || errors.tierId}</InlineAlert>}
            {accessSections.access.error && (
              <InlineAlert tone="error">
                {accessSections.access.error}{' '}
                <button type="button" className="link" onClick={() => retryAccess('access')}>{t('common.retry')}</button>
              </InlineAlert>
            )}
            {!accessSections.access.error && accessErrorIds.length > 0 && (
              <InlineAlert tone="warning">
                {t('common.error')}{' '}
                <button type="button" className="link" onClick={() => retryAccess('access')}>{t('common.retry')}</button>
              </InlineAlert>
            )}
            <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
          </>
        )}
        state={(
          <PagedState loading={listSections.list.loading} error={listSections.list.error} empty={!rows.length} onRetry={() => retryList('list')} meta={meta} onPageChange={setPage}>
            <>
              <p className="muted browse-count" aria-live="polite">
                {Number(meta?.total || rows.length)} {t('links.tiers')}
              </p>
              {tierGroups.map((group) => (
                <section className="tier-creator-group" key={group.key}>
                  <header className="tier-creator-head">
                    <div>
                      <p className="eyebrow">{t('roles.creator')}</p>
                      {group.creator?.username ? (
                        <h3>
                          <Link to={`/u/${encodeURIComponent(group.creator.username)}`}>
                            {group.creator.displayName || group.creator.username}
                          </Link>
                        </h3>
                      ) : (
                        <h3>{group.creator?.displayName || t('tiers.creatorId')}</h3>
                      )}
                    </div>
                    <span className="muted">{group.tiers.length} {t('links.tiers')}</span>
                  </header>
                  <div className="tier-grid tier-browse-grid">
                    {group.tiers.map((tier) => {
                      const hasAccess = Boolean(accessMap[tier.id]);
                      return (
                        <TierCard
                          key={tier.id}
                          tier={tier}
                          cycleLabel={t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}
                          benefitsLabel={t('tiers.benefits')}
                          accessLabel={hasAccess ? t('tiers.hasAccess') : t('tiers.noAccess')}
                          hasAccess={hasAccess}
                          currencyLabel={t('ux.selectedCurrency')}
                          currency={currency}
                          onCurrencyChange={setCurrency}
                          subscribeLabel={busyId === tier.id ? t('common.saving') : t('tiers.subscribe')}
                          onSubscribe={() => requestSubscribe(tier)}
                          busy={busyId === tier.id}
                          canSubscribe={canSubscribe(tier)}
                          baseLabel={t('ux.baseAmount')}
                          priceNode={<LocalizedMoney value={tier.price} currency={currency} sourceCurrency={tier.currency || 'MYR'} />}
                          selectedCurrencyLabel={t('ux.selectedCurrency')}
                          onTip={() => setTipTarget({ id: tier.creator?.username || tier.creatorId, name: tier.creator?.displayName || tier.creator?.username || '' })}
                          tipLabel={t('social.sendTip')}
                          hideCurrency
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </>
          </PagedState>
        )}
      />
      {receipt && (
        <ReceiptCard
          title={t('subscriptions.subscribed')}
          tone="success"
          status={t('ux.statusPaid')}
          charge={receipt.charge}
          rows={[
            { label: t('tiers.tierName'), value: receipt.tierName },
            { label: t('checkout.ref'), value: receipt.ref || t('common.empty') },
            { label: t('ux.selectedCurrency'), value: receipt.currency },
          ]}
        />
      )}
      <SubscribeDialog
        open={Boolean(pendingTier)}
        tier={pendingTier}
        currency={currency}
        onCurrencyChange={setCurrency}
        busy={Boolean(pendingTier && busyId === pendingTier.id)}
        failPayment={failPayment}
        onClose={() => setPendingTier(null)}
        onConfirm={confirmSubscribe}
      />
      <TipModal
        open={Boolean(tipTarget)}
        onClose={() => setTipTarget(null)}
        creatorId={tipTarget?.id}
        creatorName={tipTarget?.name}
      />
    </>
  );
}
