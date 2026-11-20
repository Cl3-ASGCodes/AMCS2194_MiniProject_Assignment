import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { subscriptions, tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, PageHeader, ReceiptCard, TierCard } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];

export default function TierBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [creatorId, setCreatorId] = useState(searchParams.get('creatorId') || '');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [access, setAccess] = useState({});
  const [currency, setCurrency] = useState('MYR');
  const [failPayment, setFailPayment] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [receipt, setReceipt] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const params = { ...(creatorId ? { creator_id: creatorId } : {}), ...(page > 1 ? { page } : {}) };
    try {
      const data = await tiers.list(params);
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]);
      setMeta(null);
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [creatorId, page]);

  useEffect(() => { load(); }, [load]);

  const userId = user?.id;
  const isAuthed = Boolean(user);
  const canAct = user?.accountStatus === 'active';

  useEffect(() => {
    if (!isAuthed) {
      setAccess({});
      return undefined;
    }
    let active = true;
    Promise.all(rows.map(async (row) => {
      try {
        const data = await tiers.access(row.id);
        return [row.id, Boolean(data.data?.hasAccess)];
      } catch (_) {
        return [row.id, false];
      }
    })).then((entries) => { if (active) setAccess(Object.fromEntries(entries)); });
    return () => { active = false; };
  }, [rows, isAuthed, userId]);

  const changeCreator = (value) => {
    setCreatorId(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) next.set('creatorId', value);
    else next.delete('creatorId');
    setSearchParams(next, { replace: true });
  };

  const subscribe = async (tier) => {
    setMsg(''); setError(''); setErrors({}); setReceipt(null);
    setBusyId(tier.id);
    try {
      const data = await subscriptions.create({ tierId: tier.id, currency }, { failPayment });
      const charge = data.data?.charge || null;
      setAccess((prev) => ({ ...prev, [tier.id]: true }));
      setReceipt({ tierName: tier.tierName, charge, ref: charge?.ref || '', currency });
      setMsg(t('subscriptions.subscribed'));
    } catch (err) {
      const code = errorCode(err);
      if (code === 'PAYMENT_FAILED') setError(t('subscriptions.paymentFailed'));
      else if (code === 'SELF_SUBSCRIPTION') setError(t('subscriptions.self'));
      else setError(errorMessage(err));
      setErrors(fieldErrors(err));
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
      <section className="card">
        <div className="filter-grid">
          <Field label={t('tiers.creatorId')} type="number" value={creatorId} onChange={(e) => changeCreator(e.target.value)} />
          <Field as="select" label={t('ux.selectedCurrency')} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((option) => <option key={option} value={option}>{option}</option>)}
          </Field>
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
        <p className="fee-note"><strong>{t('ux.creatorFeeTitle')}</strong> {t('ux.creatorFeeText')}</p>
      </section>
      <PageState loading={loading} error={loadError} empty={!rows.length} onRetry={load}>
        <>
          <div className="tier-grid">
            {rows.map((tier) => {
              const hasAccess = Boolean(access[tier.id]);
              return (
                <TierCard
                  key={tier.id}
                  tier={tier}
                  cycleLabel={t(tier.billingCycle === 'yearly' ? 'tiers.yearly' : 'tiers.monthly')}
                  benefitsLabel={t('tiers.benefits')}
                  accessLabel={hasAccess ? t('tiers.hasAccess') : t('tiers.noAccess')}
                  hasAccess={hasAccess}
                  currencyLabel={t('ux.selectedCurrency')}
                  currencies={[currency]}
                  currency={currency}
                  onCurrencyChange={setCurrency}
                  subscribeLabel={busyId === tier.id ? t('common.saving') : t('tiers.subscribe')}
                  onSubscribe={() => subscribe(tier)}
                  busy={busyId === tier.id}
                  canSubscribe={canSubscribe(tier)}
                  baseLabel={t('ux.baseMYR')}
                  selectedCurrencyLabel={t('ux.selectedCurrency')}
                  tipTo={`/tips?creatorId=${tier.creatorId}`}
                  tipLabel={t('links.tips')}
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
    </>
  );
}
