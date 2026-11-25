import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../context/CurrencyContext';
import LocalizedMoney from '../../components/LocalizedMoney';
import Pagination from '../../components/Pagination';
import PageState from '../../components/PageState';
import { Avatar, InlineAlert, LimitedText, StatusBadge, StatusLine } from '../../components/ui';
import { isActiveSkin, isOwnedSkin, resolveSelectedSkin, skinGradient } from './skinUtils';

export default function SkinSelectionPanel({
  user,
  rows = [],
  meta = null,
  ownedIds = [],
  profileSkin = null,
  selectedSkin = null,
  mode = 'manage',
  canAct = false,
  busy = false,
  busyId = null,
  onPreview,
  onStage,
  onApply,
  onPageChange,
  loading = false,
  error = '',
  ownedError = '',
  onRetryList,
  onRetryOwned,
  compact = false,
}) {
  const { t } = useTranslation();
  const { currency } = useCurrency();
  const [previewId, setPreviewId] = useState(null);
  const localSelected = resolveSelectedSkin(rows, previewId, profileSkin);
  const selected = selectedSkin || localSelected;
  const displayName = user?.displayName || user?.username || '';

  const preview = (skin) => {
    setPreviewId(skin.id);
    onPreview?.(skin.id);
  };

  const selectedMatches = (skin) => selectedSkin && String(selectedSkin.id) === String(skin.id);
  const previewing = (skin) => previewId !== null && !selectedSkin && String(previewId) === String(skin.id);
  const active = (skin) => isActiveSkin(skin, profileSkin);
  const owned = (skin) => Boolean(skin?.default) || isOwnedSkin(skin, ownedIds);

  return (
    <div className={`skin-selection ${compact ? 'skin-selection-compact' : ''}`.trim()}>
      {ownedError ? (
        <InlineAlert tone="error">
          {ownedError}{' '}
          <button type="button" className="link" onClick={() => onRetryOwned?.()}>{t('common.retry')}</button>
        </InlineAlert>
      ) : null}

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
              {active(selected) ? <StatusBadge tone="success">{t('skins.active')}</StatusBadge> : null}
              {mode === 'staged' && selectedSkin && !active(selected) ? <StatusBadge tone="info">{t('skins.pending')}</StatusBadge> : null}
              <StatusBadge tone={owned(selected) ? 'success' : 'warning'}>
                {owned(selected) ? t('skins.previewOwned') : t('skins.previewUnowned')}
              </StatusBadge>
            </div>
            {!selected.default ? <p className="muted"><LocalizedMoney value={selected.price} currency={currency} /></p> : null}
            <div className="button-row">
              {mode === 'manage' && canAct && owned(selected) ? (
                <button type="button" className="btn" disabled={busy || busyId === selected.id} onClick={() => onApply?.(selected.id)}>
                  {busyId === selected.id ? t('common.saving') : t('skins.apply')}
                </button>
              ) : null}
              {mode === 'staged' && canAct && owned(selected) && !active(selected) ? (
                <button type="button" className="btn" disabled={busy} onClick={() => onStage?.(selected.id)}>
                  {selectedMatches(selected) ? t('skins.pending') : t('skins.stage')}
                </button>
              ) : null}
              {mode === 'staged' && canAct && (profileSkin || selected.default) ? (
                <button type="button" className="ghost" disabled={busy} onClick={() => onStage?.(null)}>
                  {t('skins.none')}
                </button>
              ) : null}
              {!owned(selected) ? (
                <Link className="btn ghost" to="/items?type=skin">{t('skins.buySkin')}</Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className="card">
        <PageState loading={loading} error={error} empty={!rows.length} emptyText={t('skins.empty')} onRetry={() => onRetryList?.()}>
          <>
            <div className="skin-grid">
              {rows.map((skin) => {
                const current = active(skin);
                const isOwned = owned(skin);
                const isPreviewing = previewing(skin) || selectedMatches(skin);
                return (
                  <article className={`card skin-card ${isPreviewing ? 'skin-card-selected' : ''}`} key={skin.id}>
                    <button
                      type="button"
                      className="skin-card-preview"
                      style={{ background: skinGradient(skin) }}
                      aria-label={`${t('skins.preview')}: ${skin.itemName}`}
                      aria-pressed={isPreviewing}
                      onClick={() => preview(skin)}
                    >
                      <span className="skin-card-mark">{String(skin.itemName || '?').slice(0, 1).toUpperCase()}</span>
                    </button>
                    <div className="skin-card-content">
                      <LimitedText as="h3" className="wrap-anywhere">{skin.itemName}</LimitedText>
                      <StatusLine>
                        <StatusBadge tone={isOwned ? 'success' : 'neutral'}>{isOwned ? t('skins.owned') : t('skins.unowned')}</StatusBadge>
                        {current ? <StatusBadge tone="info">{t('skins.current')}</StatusBadge> : null}
                        {selectedMatches(skin) && mode === 'staged' ? <StatusBadge tone="success">{t('skins.pending')}</StatusBadge> : null}
                        {previewing(skin) ? <StatusBadge tone="success">{t('skins.previewing')}</StatusBadge> : null}
                      </StatusLine>
                      <p className="muted"><LocalizedMoney value={skin.price} currency={currency} /></p>
                      <div className="actions">
                        {mode === 'staged' ? (
                          <button type="button" className="ghost" disabled={!canAct || !isOwned || busy} onClick={() => onStage?.(skin.id)}>
                            {selectedMatches(skin) ? t('skins.pending') : t('skins.stage')}
                          </button>
                        ) : (
                          <button type="button" className="ghost" onClick={() => preview(skin)}>
                            {t('skins.preview')}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <Pagination meta={meta} onChange={(next) => onPageChange?.(next.page)} />
          </>
        </PageState>
      </section>
    </div>
  );
}
