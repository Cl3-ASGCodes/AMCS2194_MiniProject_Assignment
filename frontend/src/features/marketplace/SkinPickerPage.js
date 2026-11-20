import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { purchases, skins } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, LimitedText, Money, PageHeader, StatusBadge } from '../../components/ui';

export default function SkinPickerPage() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const canAct = user?.accountStatus === 'active';
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [busyReset, setBusyReset] = useState(false);
  const [appliedId, setAppliedId] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [ownedIds, setOwnedIds] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await skins.list(page > 1 ? { page } : {});
      setRows(data.data || []);
      setMeta(data.meta || null);
    } catch (err) {
      setRows([]); setMeta(null); setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setOwnedIds([]);
      return undefined;
    }
    purchases.mine({ limit: 100 })
      .then((data) => {
        if (!active) return;
        setOwnedIds((data.data || [])
          .filter((row) => row.paymentStatus === 'paid')
          .map((row) => String(row.itemId)));
      })
      .catch(() => { if (active) setOwnedIds([]); });
    return () => { active = false; };
  }, [user?.id]);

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
      </section>

      <section className="card">
        <PageState loading={loading} error={loadError} empty={!rows.length} emptyText={t('skins.empty')} onRetry={load}>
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
