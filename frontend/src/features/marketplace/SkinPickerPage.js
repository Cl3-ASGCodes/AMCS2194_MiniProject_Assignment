import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { skins } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';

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
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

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

  const clearMessages = () => { setMsg(''); setError(''); setErrors({}); };

  const apply = async (id) => {
    clearMessages();
    setBusyId(id);
    try {
      await skins.apply(id);
      await reloadUser();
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
      setMsg(t('skins.resetDone'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusyReset(false);
    }
  };

  return (
    <>
      <div className="card">
        <h1>{t('skins.title')}</h1>
        <p className="muted">{t('skins.current')}: {user?.profileSkin ? user.profileSkin : t('skins.none')}</p>
        {canAct && (
          <button type="button" className="ghost" disabled={busyReset || !user?.profileSkin} onClick={reset}>
            {busyReset ? t('common.saving') : t('skins.reset')}
          </button>
        )}
        {error && <p className="err">{error}</p>}
        {msg && <p className="ok">{msg}</p>}
        {errors.itemId && <small className="err">{errors.itemId}</small>}
      </div>

      <div className="card">
        <PageState loading={loading} error={loadError} empty={!rows.length} emptyText={t('skins.empty')} onRetry={load}>
          <table>
            <thead>
              <tr>
                <th>{t('items.itemName')}</th>
                <th>{t('items.price')}</th>
                <th>{t('common.status')}</th>
                <th>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((skin) => (
                <tr key={skin.id}>
                  <td>{skin.itemName}</td>
                  <td>{skin.price}</td>
                  <td>
                    {String(user?.profileSkin) === String(skin.id) && <span className="pill ready">{t('skins.current')}</span>}
                  </td>
                  <td>
                    {canAct && (
                      <button type="button" disabled={busyId === skin.id} onClick={() => apply(skin.id)}>
                        {busyId === skin.id ? t('common.saving') : t('skins.apply')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
        </PageState>
      </div>
    </>
  );
}
