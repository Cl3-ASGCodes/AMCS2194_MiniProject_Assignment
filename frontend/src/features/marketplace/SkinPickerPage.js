import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, errorCode, fieldErrors } from '../../api/client';
import { skins } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import CurrencySelect from '../../components/CurrencySelect';
import { ConfirmDialog, InlineAlert, PageHeader } from '../../components/ui';
import { useToast } from '../../components/Toast';
import SkinSelectionPanel from './SkinSelectionPanel';
import useSkinCatalog from './useSkinCatalog';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

export default function SkinPickerPage() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const { notify } = useToast();
  const canAct = user?.accountStatus === 'active';
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [busyReset, setBusyReset] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const { currency, setCurrency } = useCurrency();
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const limit = useResponsivePageSize({
    minItemWidth: 240,
    gap: 14,
    itemHeight: 320,
    minRows: 2,
    maxRows: 4,
    min: 6,
    max: 36,
  });
  const { sections, rows, meta, ownedIds, retry } = useSkinCatalog(user?.id, page, true, limit);

  const clearMessages = useMemo(() => () => { setMsg(''); setError(''); setErrors({}); }, []);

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
      const message = errorCode(err) === 'SKIN_NOT_OWNED' ? t('skins.notOwned') : errorMessage(err);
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
          <button type="button" className="ghost" disabled={busyReset || !user?.profileSkin} onClick={() => setResetOpen(true)}>
            {busyReset ? t('common.saving') : t('skins.reset')}
          </button>
        ) : null}
        {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}
        {msg ? <InlineAlert tone="success">{msg}</InlineAlert> : null}
        {errors.itemId ? <InlineAlert tone="error">{errors.itemId}</InlineAlert> : null}
      </section>

      <SkinSelectionPanel
        user={user}
        rows={rows}
        meta={meta}
        ownedIds={ownedIds}
        profileSkin={user?.profileSkin}
        mode="manage"
        canAct={canAct}
        busyId={busyId}
        onApply={apply}
        onPageChange={setPage}
        loading={sections.list.loading}
        error={sections.list.error}
        ownedError={sections.owned.error}
        onRetryList={() => retry('list')}
        onRetryOwned={() => retry('owned')}
      />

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
