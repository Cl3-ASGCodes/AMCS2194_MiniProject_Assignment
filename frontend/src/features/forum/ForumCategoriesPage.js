import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { forum, moderation } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import Icon from '../../components/Icon';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { ConfirmDialog, InlineAlert, LimitedText, Modal, PagedCollection, PageHeader, StatusBadge, StatusDialog } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const EMPTY_CATEGORY = { categoryName: '', description: '' };
const EMPTY_ROWS = [];

export default function ForumCategoriesPage() {
  const { t } = useTranslation();
  const { user, reloadUser } = useAuth();
  const [searchParams] = useSearchParams();
  const mine = searchParams.get('mine') === '1' || searchParams.get('mine') === 'true';
  const canCreate = Boolean(user) && user.accountStatus === 'active';
  const canManageCategory = (row) => {
    if (!user || !row) return false;
    if (hasRole(user, 'admin') || hasRole(user, 'moderator')) return true;
    if (row.ownerId != null && String(row.ownerId) === String(user.id)) return true;
    const scope = { scopeType: 'forum_category', scopeId: row.id };
    return hasRole(user, 'forum_owner', scope) || hasRole(user, 'forum_moderator', scope);
  };
  const [page, setPage] = useState(1);
  const limit = useResponsivePageSize({
    minItemWidth: 260,
    gap: 16,
    itemHeight: 220,
    minRows: 2,
    maxRows: 5,
    min: 6,
    max: 40,
  });
  const [form, setForm] = useState(EMPTY_CATEGORY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState(null);
  const [busyKey, setBusyKey] = useState('');
  const [dialog, setDialog] = useState(null);
  const [edit, setEdit] = useState(EMPTY_CATEGORY);
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [moderatorIds, setModeratorIds] = useState({});
  const [rowError, setRowError] = useState('');
  const [rowOverrides, setRowOverrides] = useState({});
  const [removedIds, setRemovedIds] = useState([]);

  const loaders = useMemo(() => ({
    categories: (params, { signal }) => forum.listCategories(params, { signal }),
    moderators: (params, { signal }) => (
      params.enabled ? moderation.listModerators({ signal }) : { data: [] }
    ),
  }), []);
  const params = useMemo(() => ({
    categories: { page, limit, ...(mine ? { mine: 1 } : {}) },
    moderators: { enabled: Boolean(user) },
  }), [page, limit, mine, user]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const categorySection = sections.categories;
  const moderatorSection = sections.moderators;
  const moderators = moderatorSection.data || EMPTY_ROWS;
  const rows = (categorySection.data || EMPTY_ROWS)
    .filter((row) => !removedIds.includes(String(row.id)))
    .map((row) => (rowOverrides[row.id] ? { ...row, ...rowOverrides[row.id] } : row));

  const closeDialog = () => setDialog(null);
  const showStatus = (message, tone = 'success') => setStatus({ title: t('forum.statusTitle'), message, tone });

  const openCreate = () => {
    setForm(EMPTY_CATEGORY);
    setErrors({});
    setFormError('');
    setDialog({ type: 'create' });
  };

  const create = async (e) => {
    e.preventDefault();
    setBusyKey('create');
    setFormError('');
    setErrors({});
    try {
      await forum.createCategory({ categoryName: form.categoryName, description: form.description || undefined });
      if (reloadUser) {
        try { await reloadUser(); } catch (_) { /* scoped grant reload is best-effort */ }
      }
      setForm(EMPTY_CATEGORY);
      setRowOverrides({});
      setRemovedIds([]);
      setPage(1);
      if (page === 1) retry('categories');
      closeDialog();
      showStatus(t('forum.created'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const startEdit = (row) => {
    setEdit({ categoryName: row.categoryName || '', description: row.description || '' });
    setEditErrors({});
    setEditError('');
    setRowError('');
    setDialog({ type: 'edit', id: row.id });
  };

  const update = async (e) => {
    e.preventDefault();
    const id = dialog?.id;
    setBusyKey(`edit:${id}`);
    setEditErrors({});
    setEditError('');
    try {
      const result = await forum.updateCategory(id, { categoryName: edit.categoryName, description: edit.description || null });
      const updated = result?.data !== undefined ? result.data : result;
      setRowOverrides((current) => ({ ...current, [id]: updated }));
      closeDialog();
      showStatus(t('forum.categoryUpdated'));
    } catch (err) {
      setEditErrors(fieldErrors(err));
      setEditError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const exitCategory = async (id, confirm) => {
    setBusyKey(`exit:${id}`);
    setRowError('');
    try {
      const result = confirm ? await forum.deleteCategory(id, true) : await forum.leaveCategory(id, false);
      const payload = result?.data !== undefined ? result.data : result;
      if (confirm || payload?.deleted) setRemovedIds((current) => [...current, String(id)]);
      if (reloadUser) await reloadUser();
      else retry('categories');
      closeDialog();
      showStatus(payload?.deleted ? t('forum.deletedForum') : t('forum.left'));
    } catch (err) {
      if (errorCode(err) === 'FORUM_WITHOUT_OWNER') {
        setRowError(t('forum.forumWithoutOwner'));
        setDialog({ type: 'conflict', id });
      } else {
        closeDialog();
        showStatus(errorMessage(err), 'error');
      }
    } finally {
      setBusyKey('');
    }
  };

  const assignModerator = async (e) => {
    e.preventDefault();
    const id = dialog?.id;
    const userId = Number(moderatorIds[id]);
    if (!userId) {
      setRowError(t('common.required'));
      return;
    }
    setBusyKey(`assign:${id}`);
    setRowError('');
    try {
      await forum.assignModerator(id, userId);
      setModeratorIds({ ...moderatorIds, [id]: '' });
      retry('moderators');
      closeDialog();
      showStatus(t('forum.moderatorAssigned'));
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const revokeModerator = async (id, userId) => {
    setBusyKey(`revoke:${id}:${userId}`);
    try {
      await forum.revokeModerator(id, userId);
      retry('moderators');
      closeDialog();
      showStatus(t('forum.moderatorRevoked'));
    } catch (err) {
      closeDialog();
      showStatus(errorMessage(err), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const forumModerators = (id) => moderators.filter((moderator) => (
    (moderator.forums || []).some((grant) => String(grant.categoryId) === String(id))
  ));

  const moderatorState = (row) => (
    <>
      {moderatorSection.loading && <p className="muted" role="status">{t('common.loading')}</p>}
      {moderatorSection.error && (
        <InlineAlert tone="error">
          {moderatorSection.error}{' '}
          <button type="button" className="link" onClick={() => retry('moderators')}>{t('common.retry')}</button>
        </InlineAlert>
      )}
      <div className="moderator-assign">
        <button
          type="button"
          className="ghost"
          onClick={() => { setRowError(''); setDialog({ type: 'assign', id: row.id }); }}
        >
          {t('forum.assignModerator')}
        </button>
      </div>
      {forumModerators(row.id).map((moderator) => (
        <div className="moderation-row-head" key={moderator.id}>
          <StatusBadge tone="info">{t('roles.forum_moderator')}</StatusBadge>
          <span><LimitedText>{moderator.displayName || moderator.username || moderator.id}</LimitedText></span>
          <button
            type="button"
            className="link"
            onClick={() => setDialog({ type: 'revoke', id: row.id, userId: moderator.id, name: moderator.displayName || moderator.username || moderator.id })}
          >
            {t('forum.revokeModerator')}
          </button>
        </div>
      ))}
    </>
  );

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
        <p>{t('common.view')} <Icon name="arrowRight" size={14} /></p>
        {canManageCategory(row) && (
          <div className="forum-manage">
            <div className="actions">
              <button type="button" className="ghost" onClick={() => startEdit(row)}>{t('forum.editCategory')}</button>
              <button type="button" className="ghost" disabled={busyKey === `exit:${row.id}`} onClick={() => setDialog({ type: 'leave', id: row.id })}>{t('forum.leave')}</button>
              <button type="button" disabled={busyKey === `exit:${row.id}`} onClick={() => setDialog({ type: 'delete', id: row.id })}>{t('forum.deleteForum')}</button>
            </div>
            {moderatorState(row)}
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      <PagedCollection
        header={(
          <>
            <div className="actions">
              {canCreate && (
                <button type="button" onClick={openCreate}>{t('forum.createCategory')}</button>
              )}
              <Link className={mine ? 'chip' : 'chip active'} to="/forum">{t('forum.categoryTitle')}</Link>
              {user && <Link className={mine ? 'chip active' : 'chip'} to="/forum?mine=1">{t('social.myForums', 'My Forums')}</Link>}
            </div>
            <PageHeader eyebrow={t('ux.community')} title={mine ? t('social.myForums', 'My Forums') : t('forum.categoryTitle')} />
          </>
        )}
        state={(
          <div className="card">
            <PageState
              loading={categorySection.loading}
              error={categorySection.error}
              empty={!rows.length}
              emptyText={t('forum.emptyCategories')}
              onRetry={() => retry('categories')}
            >
              {() => (
                <>
                  <div className="quick-grid forum-hub-grid">
                    {rows.map((row) => (canManageCategory(row)
                      ? <article className="quick-card" key={row.id}>{cardBody(row, false)}</article>
                      : <Link className="quick-card" key={row.id} to={`/forum/threads?category_id=${row.id}`}>{cardBody(row, true)}</Link>))}
                  </div>
                  <Pagination meta={categorySection.meta} onChange={(next) => setPage(next.page)} />
                </>
              )}
            </PageState>
          </div>
        )}
      />

      <Modal
        open={dialog?.type === 'create'}
        onClose={closeDialog}
        title={t('forum.createCategory')}
        closeLabel={t('common.close')}
        size="wide"
      >
        <form onSubmit={create}>
          <Field label={t('forum.categoryName')} value={form.categoryName} maxLength={100} onChange={(e) => setForm({ ...form, categoryName: e.target.value })} error={errors.categoryName} required />
          <Field as="textarea" rows={3} label={t('forum.description')} value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
          <div className="actions">
            <button disabled={busyKey === 'create'}>{busyKey === 'create' ? t('common.saving') : t('forum.createCategory')}</button>
            <button type="button" className="ghost" onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={dialog?.type === 'edit'}
        onClose={closeDialog}
        title={t('forum.editCategory')}
        closeLabel={t('common.close')}
        size="wide"
      >
        <form onSubmit={update}>
          <Field label={t('forum.categoryName')} value={edit.categoryName} maxLength={100} onChange={(e) => setEdit({ ...edit, categoryName: e.target.value })} error={editErrors.categoryName} required />
          <Field as="textarea" rows={3} label={t('forum.description')} value={edit.description} maxLength={2000} onChange={(e) => setEdit({ ...edit, description: e.target.value })} error={editErrors.description} />
          {editError && <InlineAlert tone="error">{editError}</InlineAlert>}
          <div className="actions">
            <button disabled={busyKey === `edit:${dialog?.id}`}>{busyKey === `edit:${dialog?.id}` ? t('common.saving') : t('common.save')}</button>
            <button type="button" className="ghost" onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={dialog?.type === 'leave'}
        onClose={closeDialog}
        onConfirm={() => exitCategory(dialog.id, false)}
        title={t('forum.leave')}
        message={t('forum.leaveWarning')}
        confirmLabel={t('forum.leave')}
        busy={busyKey === `exit:${dialog?.id}`}
      />
      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onClose={closeDialog}
        onConfirm={() => exitCategory(dialog.id, true)}
        title={t('forum.deleteForum')}
        message={t('forum.deleteWarning')}
        confirmLabel={t('common.delete')}
        tone="error"
        busy={busyKey === `exit:${dialog?.id}`}
      />
      <ConfirmDialog
        open={dialog?.type === 'conflict'}
        onClose={closeDialog}
        onConfirm={() => exitCategory(dialog.id, true)}
        title={t('forum.deleteForum')}
        message={t('forum.forumWithoutOwner')}
        confirmLabel={t('forum.confirmForumDelete')}
        tone="error"
        busy={busyKey === `exit:${dialog?.id}`}
      />

      <Modal
        open={dialog?.type === 'assign'}
        onClose={closeDialog}
        title={t('forum.assignModerator')}
        closeLabel={t('common.close')}
        size="narrow"
      >
        <form onSubmit={assignModerator}>
          <Field
            label={t('forum.moderatorUserId')}
            type="number"
            min={1}
            value={moderatorIds[dialog?.id] || ''}
            onChange={(e) => setModeratorIds({ ...moderatorIds, [dialog.id]: e.target.value })}
          />
          {rowError && <InlineAlert tone="error">{rowError}</InlineAlert>}
          <div className="actions">
            <button disabled={busyKey === `assign:${dialog?.id}`}>{t('forum.assignModerator')}</button>
            <button type="button" className="ghost" onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={dialog?.type === 'revoke'}
        onClose={closeDialog}
        onConfirm={() => revokeModerator(dialog.id, dialog.userId)}
        title={t('forum.revokeModerator')}
        message={`${dialog?.name || ''} ${t('forum.confirmAction')}`.trim()}
        confirmLabel={t('forum.revokeModerator')}
        busy={busyKey === `revoke:${dialog?.id}:${dialog?.userId}`}
      />

      <StatusDialog
        open={Boolean(status)}
        onClose={() => setStatus(null)}
        title={status?.title || t('forum.statusTitle')}
        message={status?.message || ''}
        tone={status?.tone || 'info'}
      />
    </>
  );
}
