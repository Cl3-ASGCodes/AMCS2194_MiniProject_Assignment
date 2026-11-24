import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { purchases, skins } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import LocalizedMoney from '../../components/LocalizedMoney';
import Pagination from '../../components/Pagination';
import PageState from '../../components/PageState';
import { Avatar, ConfirmDialog, InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';
import { useToast } from '../../components/Toast';
import useAsyncSections from '../../hooks/useAsyncSections';

function skinGradient(skin) {
  const seed = `${skin?.id || ''}|${skin?.itemName || ''}`;
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = ((hash << 5) - hash + seed.charCodeAt(index)) | 0;
  const hue = Math.abs(hash) % 360;
  return `linear-gradient(135deg, hsl(${hue}, 68%, 34%), hsl(${(hue + 52) % 360}, 72%, 18%))`;
}

export default function SkinPickerPage() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const { notify } = useToast();
  const canAct = user?.accountStatus === 'active';
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [busyReset, setBusyReset] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [previewId, setPreviewId] = useState(null);
  const { currency, setCurrency } = useCurrency();
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  const loaders = useMemo(() => ({
    list: (params, { signal }) => skins.list(params, { signal }),
    owned: async (params, { signal }) => {
      if (!params?.userId) return { data: [] };
      const result = await purchases.mine({ limit: 100 }, { signal });
      const rows = Array.isArray(result?.data) ? result.data : (result?.data?.data || []);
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
  const profileSkin = user?.profileSkin;
  const profileSkinId = profileSkin?.id ?? profileSkin;
  const displayName = user?.displayName || user?.username || '';
  const isOwned = (skin) => ownedIds.includes(String(skin.id)) || Boolean(skin.owned ?? skin.isOwned ?? skin.purchased ?? skin.hasPurchase);
  const isActive = (skin) => String(profileSkin) === String(skin.id)
    || String(profileSkin) === String(skin.itemName)
    || String(profileSkinId) === String(skin.id);
  const selected = rows.find((skin) => String(skin.id) === String(previewId))
    || rows.find((skin) => isActive(skin))
    || rows[0]
    || null;

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };

  const apply = async (id) => {
    clearMessages();
    setBusyId(id);
    try {
      await skins.apply(id);
      await reloadUser();
      setMsg(t('skins.applySuccess'));
      notify(t('skins.applySuccess'), 'success');
    } catch (err) {
      setErrors(fieldErrors(err));
      const message = err?.response?.status === 403 ? t('skins.notOwned') : errorMessage(err);
      setError(message);
      notify(message, 'error');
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
      setResetOpen(false);
      setMsg(t('skins.resetSuccess'));
      notify(t('skins.resetSuccess'), 'success');
    } catch (err) {
      setErrors(fieldErrors(err));
      const message = errorMessage(err);
      setError(message);
      notify(message, 'error');
    } finally {
      setBusyReset(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={t('ux.account')}
        title={t('skins.title')}
        description={<span className="wrap-anywhere">{t('skins.subtitle')}</span>}
        actions={<Link className="btn ghost" to="/items?type=skin">{t('skins.buySkin')}</Link>}
      />

      <section className="card">
        <div className="skin-controls">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </div>
        {canAct ? (
          <button type="button" className="ghost" disabled={busyReset || !profileSkin} onClick={() => setResetOpen(true)}>
            {busyReset ? t('common.saving') : t('skins.reset')}
          </button>
        ) : null}
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}
        {msg ? <InlineAlert tone="success">{msg}</InlineAlert> : null}
        {errors.itemId ? <InlineAlert tone="error">{errors.itemId}</InlineAlert> : null}
        {sections.owned.error ? (
          <InlineAlert tone="error">
            {sections.owned.error}{' '}
            <button type="button" className="link-button" onClick={() => retry('owned')}>{t('common.retry')}</button>
          </InlineAlert>
        ) : null}
      </section>

      {selected ? (
        <section className="panel skin-preview-panel" aria-label={t('skins.previewTitle')}>
          <div className="skin-profile-preview">
            <div className="skin-preview-banner" style={{ background: skinGradient(selected) }}>
              <Avatar name={displayName} src={user?.avatarUrl} size="lg" />
              <span className="skin-preview-handle">@{displayName}</span>
            </div>
            <div className="skin-preview-body">
              <strong className="wrap-anywhere">{displayName || t('skins.previewName')}</strong>
              <span className="muted">{t('skins.previewDescription')}</span>
            </div>
          </div>
          <div className="skin-preview-details">
            <h2 className="wrap-anywhere">{selected.itemName}</h2>
            <div className="chip-row">
              {isActive(selected) ? <StatusBadge tone="success">{t('skins.active')}</StatusBadge> : null}
              <StatusBadge tone={isOwned(selected) ? 'success' : 'warning'}>
                {isOwned(selected) ? t('skins.previewOwned') : t('skins.previewUnowned')}
              </StatusBadge>
            </div>
            <p className="muted"><LocalizedMoney value={selected.price} currency={currency} /></p>
            <div className="button-row">
              {canAct && isOwned(selected) ? (
                <button type="button" className="btn" disabled={busyId === selected.id} onClick={() => apply(selected.id)}>
                  {busyId === selected.id ? t('common.saving') : t('skins.apply')}
                </button>
              ) : null}
              {!isOwned(selected) ? (
                <Link className="btn ghost" to="/items?type=skin">{t('skins.buySkin')}</Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className="card">
        <PageState loading={sections.list.loading} error={sections.list.error} empty={!rows.length} emptyText={t('skins.empty')} onRetry={() => retry('list')}>
          <>
            <div className="skin-grid">
              {rows.map((skin) => {
                const current = isActive(skin);
                const owned = isOwned(skin);
                const previewing = selected?.id === skin.id;
                return (
                  <article className={`card skin-card ${previewing ? 'skin-card-selected' : ''}`} key={skin.id}>
                    <button
                      type="button"
                      className="skin-card-preview"
                      style={{ background: skinGradient(skin) }}
                      aria-label={`${t('skins.preview')}: ${skin.itemName}`}
                      aria-pressed={previewing}
                      onClick={() => setPreviewId(skin.id)}
                    >
                      <span className="skin-card-mark">{String(skin.itemName || '?').slice(0, 1).toUpperCase()}</span>
                    </button>
                    <div className="skin-card-content">
                      <LimitedText as="h3" className="wrap-anywhere">{skin.itemName}</LimitedText>
                      <div className="status-line">
                        <StatusBadge tone={owned ? 'success' : 'neutral'}>{owned ? t('skins.owned') : t('skins.unowned')}</StatusBadge>
                        {current ? <StatusBadge tone="info">{t('skins.current')}</StatusBadge> : null}
                        {previewing ? <StatusBadge tone="success">{t('skins.previewing')}</StatusBadge> : null}
                      </div>
                      <p className="muted"><LocalizedMoney value={skin.price} currency={currency} /></p>
                      <div className="actions">
                        <button type="button" className="ghost" onClick={() => setPreviewId(skin.id)}>
                          {t('skins.preview')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
      </section>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={reset}
        title={t('skins.resetTitle')}
        message={t('skins.resetMessage')}
        confirmLabel={t('skins.reset')}
        cancelLabel={t('common.cancel')}
        tone="error"
        busy={busyReset}
      />
    </>
  );
}
