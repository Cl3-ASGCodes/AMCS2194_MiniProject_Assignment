import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { subscriptions, tiers } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, PageHeader, TierCard } from '../../components/ui';

const CURRENCIES = ['MYR', 'USD', 'SGD', 'JPY', 'EUR'];

export default function TierBrowsePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [creatorId, setCreatorId] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [access, setAccess] = useState({});
  const [currencies, setCurrencies] = useState({});
  const [failPayment, setFailPayment] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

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

  const subscribe = async (tier) => {
    setMsg(''); setError(''); setErrors({});
    setBusyId(tier.id);
    try {
      await subscriptions.create(
        { tierId: tier.id, currency: currencies[tier.id] || 'MYR' },
        { failPayment },
      );
      setAccess((prev) => ({ ...prev, [tier.id]: true }));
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
          <Field label={t('tiers.creatorId')} type="number" value={creatorId} onChange={(e) => { setCreatorId(e.target.value); setPage(1); }} />
          {process.env.NODE_ENV !== 'production' && (
            <div className="filter-option">
              <label className="check">
                <input type="checkbox" checked={failPayment} onChange={(e) => setFailPayment(e.target.checked)} /> {t('checkout.forceFail')}
              </label>
              <p className="muted">{t('checkout.forceFailHelp')}</p>
            </div>
          )}
        </div>
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        {(errors.currency || errors.tierId) && <InlineAlert tone="error">{errors.currency || errors.tierId}</InlineAlert>}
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
                  currencyLabel={t('common.currency')}
                  currencies={CURRENCIES}
                  currency={currencies[tier.id] || 'MYR'}
                  onCurrencyChange={(value) => setCurrencies((prev) => ({ ...prev, [tier.id]: value }))}
                  subscribeLabel={busyId === tier.id ? t('common.saving') : t('tiers.subscribe')}
                  onSubscribe={() => subscribe(tier)}
                  busy={busyId === tier.id}
                  canSubscribe={canSubscribe(tier)}
                />
              );
            })}
          </div>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </>
      </PageState>
    </>
  );
}
