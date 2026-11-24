import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { subscriptions, tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import Field from '../../components/Field';
import LocalizedMoney from '../../components/LocalizedMoney';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { useToast } from '../../components/Toast';
import { InlineAlert, PageHeader, ReceiptCard, TierCard } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import SubscribeDialog from './SubscribeDialog';
import TipModal from './TipModal';

export default function TierBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [creatorId, setCreatorId] = useState(searchParams.get('creatorId') || '');
  const [page, setPage] = useState(1);
  const { currency, setCurrency } = useCurrency();
  const [failPayment, setFailPayment] = useState(false);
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

  const listLoaders = useMemo(() => ({
    list: (params, { signal }) => tiers.list(params, { signal }),
  }), []);
  const listParams = useMemo(() => ({
    list: { ...(creatorId ? { creator_id: creatorId } : {}), ...(page > 1 ? { page } : {}) },
  }), [creatorId, page]);
  const { sections: listSections, retry: retryList, loadAll: loadListAll } = useAsyncSections(listLoaders, listParams, { formatError: errorMessage });

  const rows = Array.isArray(listSections.list.data) ? listSections.list.data : (listSections.list.data?.data || []);
  const meta = listSections.list.meta ?? listSections.list.data?.meta ?? null;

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

  const changeCreator = (value) => {
    setCreatorId(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('creatorId', value);
    else next.delete('creatorId');
    setSearchParams(next, { replace: true });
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
      <PageHeader
        eyebrow={t('ux.discover')}
        title={t('tiers.browseTitle')}
        description={t('ux.supportText')}
      />
      <section className="card marketplace-filters">
        <div className="filter-grid">
          <Field label={t('tiers.creatorId')} type="number" value={creatorId} onChange={(e) => changeCreator(e.target.value)} />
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
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        {(errors.currency || errors.tierId) && <InlineAlert tone="error">{errors.currency || errors.tierId}</InlineAlert>}
        {accessSections.access.error && (
          <InlineAlert tone="error">
            {accessSections.access.error}{' '}
            <button type="button" className="link-button" onClick={() => retryAccess('access')}>{t('common.retry')}</button>
          </InlineAlert>
        )}
        {!accessSections.access.error && accessErrorIds.length > 0 && (
          <InlineAlert tone="warning">
            {t('common.error')}{' '}
            <button type="button" className="link-button" onClick={() => retryAccess('access')}>{t('common.retry')}</button>
          </InlineAlert>
        )}
        <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
      </section>
      <PageState loading={listSections.list.loading} error={listSections.list.error} empty={!rows.length} onRetry={() => retryList('list')}>
        <>
          <div className="tier-grid tier-browse-grid">
            {rows.map((tier) => {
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
                  onTip={() => setTipTarget({ id: tier.creatorId, name: tier.creator?.displayName || tier.creator?.username || '' })}
                  tipLabel={t('social.sendTip')}
                  hideCurrency
                />
              );
            })}
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </>
      </PageState>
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
