import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { forum, moderation } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { InlineAlert, LimitedText, PageHeader, StatusBadge } from '../../components/ui';

const LIMIT = 20;
const EMPTY_CATEGORY = { categoryName: '', description: '' };

export default function ForumCategoriesPage() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const canManageForum = ['admin', 'moderator', 'forum_moderator', 'forum_owner'].some((role) => hasRole(user, role));
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [edit, setEdit] = useState(EMPTY_CATEGORY);
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [moderators, setModerators] = useState([]);
  const [moderatorIds, setModeratorIds] = useState({});
  const [rowError, setRowError] = useState('');
  const [conflictId, setConflictId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await forum.listCategories({ page, limit: LIMIT });
      setRows(result.data || []);
      setMeta(result.meta || null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const loadModerators = useCallback(async () => {
    try {
      const result = await moderation.listModerators();
      setModerators(result.data || []);
      setRowError('');
    } catch (err) {
      setRowError(errorMessage(err));
    }
  }, []);

  useEffect(() => { if (canManageForum) loadModerators(); }, [canManageForum, loadModerators]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setFormError('');
    setErrors({});
    try {
      await forum.createCategory({ categoryName: form.categoryName, description: form.description || undefined });
      setForm(EMPTY_CATEGORY);
      setMsg(t('forum.created'));
      setPage(1);
      if (page === 1) load();
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (row) => {
    setEditing(row.id);
    setEdit({ categoryName: row.categoryName || '', description: row.description || '' });
    setEditErrors({});
    setEditError('');
    setMsg('');
    setRowError('');
  };

  const update = async (e) => {
    e.preventDefault();
    setBusy(true);
    setEditErrors({});
    setEditError('');
    setMsg('');
    try {
      const result = await forum.updateCategory(editing, { categoryName: edit.categoryName, description: edit.description || null });
      const updated = result?.data || result;
      setRows((current) => current.map((row) => (row.id === editing ? updated : row)));
      setEditing(null);
      setMsg(t('forum.categoryUpdated'));
    } catch (err) {
      setEditErrors(fieldErrors(err));
      setEditError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const exitCategory = async (id, confirm) => {
    setBusy(true);
    setMsg('');
    setRowError('');
    try {
      const result = confirm ? await forum.deleteCategory(id, true) : await forum.leaveCategory(id, false);
      const payload = result?.data || result;
      setConflictId(null);
      setMsg(payload?.deleted ? t('forum.deletedForum') : t('forum.left'));
      if (confirm || payload?.deleted) setRows((current) => current.filter((row) => String(row.id) !== String(id)));
      if (reloadUser) await reloadUser();
      else load();
    } catch (err) {
      if (errorCode(err) === 'FORUM_WITHOUT_OWNER') {
        setConflictId(id);
        setRowError(t('forum.forumWithoutOwner'));
      } else {
        setRowError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const assignModerator = async (id) => {
    const userId = Number(moderatorIds[id]);
    if (!userId) {
      setRowError(t('common.required'));
      return;
    }
    setBusy(true);
    setMsg('');
    setRowError('');
    try {
      await forum.assignModerator(id, userId);
      setModeratorIds({ ...moderatorIds, [id]: '' });
      setMsg(t('forum.moderatorAssigned'));
      loadModerators();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const revokeModerator = async (id, userId) => {
    setBusy(true);
    setMsg('');
    setRowError('');
    try {
      await forum.revokeModerator(id, userId);
      setMsg(t('forum.moderatorRevoked'));
      loadModerators();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const forumModerators = (id) => moderators.filter((moderator) => (
    (moderator.forums || []).some((grant) => String(grant.categoryId) === String(id))
  ));

  const cardBody = (row, linked) => (
    <>
      <span className="quick-icon" aria-hidden="true">{String(row.categoryName || '?').slice(0, 1)}</span>
      <div className="category-body">
        <h3>
          {linked
            ? <LimitedText>{row.categoryName}</LimitedText>
            : <Link to={`/forum/threads?category_id=${row.id}`}><LimitedText>{row.categoryName}</LimitedText></Link>}
        </h3>
        {row.description && <p className="clamp-two wrap-anywhere" title={typeof row.description === 'string' ? row.description : undefined}>{row.description}</p>}
        <p>{t('common.view')} →</p>
        {canManageForum && (
          <div className="forum-manage">
            {editing === row.id ? (
              <form onSubmit={update}>
                <Field label={t('forum.categoryName')} value={edit.categoryName} maxLength={100} onChange={(e) => setEdit({ ...edit, categoryName: e.target.value })} error={editErrors.categoryName} required />
                <Field as="textarea" rows={3} label={t('forum.description')} value={edit.description} maxLength={2000} onChange={(e) => setEdit({ ...edit, description: e.target.value })} error={editErrors.description} />
                {editError && <InlineAlert tone="error">{editError}</InlineAlert>}
                <div className="actions">
                  <button disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
                  <button type="button" className="ghost" disabled={busy} onClick={() => setEditing(null)}>{t('common.cancel')}</button>
                </div>
              </form>
            ) : (
              <div className="actions">
                <button type="button" className="ghost" onClick={() => startEdit(row)}>{t('forum.editCategory')}</button>
                <ConfirmButton className="ghost" disabled={busy} message={t('forum.leaveWarning')} onClick={() => exitCategory(row.id, false)}>{t('forum.leave')}</ConfirmButton>
                <ConfirmButton disabled={busy} message={t('forum.deleteWarning')} onClick={() => exitCategory(row.id, true)}>{t('forum.deleteForum')}</ConfirmButton>
              </div>
            )}
            {conflictId === row.id && (
              <InlineAlert tone="warning">
                {t('forum.forumWithoutOwner')}{' '}
                <button type="button" className="ghost" disabled={busy} onClick={() => exitCategory(row.id, true)}>{t('forum.confirmForumDelete')}</button>
              </InlineAlert>
            )}
            <div className="moderator-assign">
              <Field
                label={t('forum.moderatorUserId')}
                type="number"
                min={1}
                value={moderatorIds[row.id] || ''}
                onChange={(e) => setModeratorIds({ ...moderatorIds, [row.id]: e.target.value })}
              />
              <button type="button" className="ghost" disabled={busy} onClick={() => assignModerator(row.id)}>{t('forum.assignModerator')}</button>
            </div>
            {forumModerators(row.id).map((moderator) => (
              <div className="moderation-row-head" key={moderator.id}>
                <StatusBadge tone="info">{t('roles.forum_moderator')}</StatusBadge>
                <span><LimitedText>{moderator.displayName || moderator.username || moderator.id}</LimitedText></span>
                <button type="button" className="link" disabled={busy} onClick={() => revokeModerator(row.id, moderator.id)}>{t('forum.revokeModerator')}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      {rowError && <InlineAlert tone="warning">{rowError}</InlineAlert>}
      {canManageForum && (
        <form className="card" onSubmit={create}>
          <h2>{t('forum.createCategory')}</h2>
          <Field label={t('forum.categoryName')} value={form.categoryName} maxLength={100} onChange={(e) => setForm({ ...form, categoryName: e.target.value })} error={errors.categoryName} required />
          <Field as="textarea" rows={3} label={t('forum.description')} value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
          <button disabled={busy}>{busy ? t('common.saving') : t('forum.createCategory')}</button>
        </form>
      )}
      <PageHeader eyebrow={t('ux.community')} title={t('forum.categoryTitle')} />
      <div className="card">
        <PageState loading={loading} error={error} empty={!rows.length} emptyText={t('forum.emptyCategories')} onRetry={load}>
          <>
            <div className="quick-grid">
              {rows.map((row) => (canManageForum
                ? <article className="quick-card" key={row.id}>{cardBody(row, false)}</article>
                : <Link className="quick-card" key={row.id} to={`/forum/threads?category_id=${row.id}`}>{cardBody(row, true)}</Link>))}
            </div>
            <Pagination meta={meta} onChange={(next) => setPage(next.page)} />
          </>
        </PageState>
      </div>
    </>
  );
}
