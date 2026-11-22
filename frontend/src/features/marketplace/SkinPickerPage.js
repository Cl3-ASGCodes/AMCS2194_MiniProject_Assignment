import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { purchases, skins } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, LimitedText, Money, PageHeader, StatusBadge } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

export default function SkinPickerPage() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const canAct = user?.accountStatus === 'active';
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [busyReset, setBusyReset] = useState(false);
  const [appliedId, setAppliedId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  const loaders = useMemo(() => ({
    list: (params, { signal }) => skins.list(params, { signal }),
    owned: async (params, { signal }) => {
      if (!params?.userId) return { data: [] };
      const data = await purchases.mine({ limit: 100 }, { signal });
      const rows = Array.isArray(data?.data) ? data.data : (data?.data?.data || []);
      return { data: rows.filter((row) => row.paymentStatus === 'paid').map((row) => String(row.itemId)) };
    },
  }), []);
  const params = useMemo(() => ({
    list: page > 1 ? { page } : {},
    owned: { userId: user?.id },
  }), [page, user?.id]);
  const { sections, retry } = useAsyncSections(loaders, params, { formatError: errorMessage });

  const rows = Array.isArray(sections.list.data) ? sections.list.data : (sections.list.data?.data || []);
  const meta = sections.list.meta ?? sections.list.data?.meta ?? null;
  const ownedIds = Array.isArray(sections.owned.data) ? sections.owned.data : [];

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };

  const apply = async (id) => {
    clearMessages();
    setBusyId(id);
    try {
      await skins.apply(id);
      await reloadUser();
      setAppliedId(id);
      setMsg(t('skins.applied'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(err?.response?.status === 403 ? t('skins.notOwned') : errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const reset = async () => {
    clearMessages();
    setBusyReset(true);
    try {
      await skins.reset();
      await reloadUser();
      setAppliedId(null);
      setMsg(t('skins.resetDone'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusyReset(false);
    }
  };

  const isOwned = (skin) => ownedIds.includes(String(skin.id)) || Boolean(skin.owned ?? skin.isOwned ?? skin.purchased ?? skin.hasPurchase);

  return (
    <>
      <PageHeader
        eyebrow={t('ux.account')}
        title={t('skins.title')}
        description={<span className="wrap-anywhere">{`${t('skins.current')}: ${user?.profileSkin || t('skins.none')}`}</span>}
        actions={<Link className="btn ghost" to="/items?type=skin">{t('skins.buySkin')}</Link>}
      />
      <section className="card">
        {canAct && (
          <button type="button" className="ghost" disabled={busyReset || !user?.profileSkin} onClick={reset}>
            {busyReset ? t('common.saving') : t('skins.reset')}
          </button>
        )}
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        {errors.itemId && <InlineAlert tone="error">{errors.itemId}</InlineAlert>}
        {sections.owned.error && (
          <InlineAlert tone="error">
            {sections.owned.error}{' '}
            <button type="button" className="link-button" onClick={() => retry('owned')}>{t('common.retry')}</button>
          </InlineAlert>
        )}
      </section>

      <section className="card">
        <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} emptyText={t('skins.empty')} onRetry={() => retry('list')}>
          <>
            <div className="skin-grid">
              {rows.map((skin) => {
                const current = String(user?.profileSkin) === String(skin.id) || String(user?.profileSkin) === String(skin.itemName);
                const owned = isOwned(skin);
                const applied = current || String(appliedId) === String(skin.id);
                return (
                  <article className="card" key={skin.id}>
                    <div className={`skin-preview ${current ? '' : 'default'}`}>
                      <span>{t('skins.preview')}</span>
                      <h3><LimitedText>{skin.itemName}</LimitedText></h3>
                    </div>
                    <div className="status-line">
                      <StatusBadge tone={owned ? 'success' : 'neutral'}>{owned ? t('skins.owned') : t('skins.unowned')}</StatusBadge>
                      {current && <StatusBadge tone="info">{t('skins.current')}</StatusBadge>}
                      {applied && !current && <StatusBadge tone="success">{t('skins.applied')}</StatusBadge>}
                    </div>
                    <p className="muted"><Money value={skin.price} currency="MYR" /></p>
                    <div className="actions">
                      {canAct && (
                        <button type="button" disabled={busyId === skin.id} onClick={() => apply(skin.id)}>
                          {busyId === skin.id ? t('common.saving') : t('skins.apply')}
                        </button>
                      )}
                      {!owned && <Link className="btn ghost" to="/items?type=skin">{t('skins.buySkin')}</Link>}
                    </div>
                  </article>
                );
              })}
            </div>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
      </section>
    </>
  );
}
