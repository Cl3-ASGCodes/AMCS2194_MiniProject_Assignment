import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { forum } from '../../api/modules';
import { hasRole, useAuth } from '../../auth/AuthContext';
import { statusTone } from '../../config/status';
import Field from '../../components/Field';
import { InlineSearchBox } from '../../components/InlineSearch';
import PageState from '../../components/PageState';
import Pagination from '../../components/Pagination';
import { AuthorLink, ConfirmDialog, FilterLink, FilterPagedGrid, FilterRail, formatDate, InlineAlert, LimitedText, Modal, PageHeader, StatusBadge, StatusDialog } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';
import ReportLink from '../moderation/ReportLink';

const EMPTY_THREAD = { categoryId: '', title: '', threadBody: '' };
const EMPTY_ROWS = [];
const SORTS = ['new', 'hot', 'top'];

export default function ForumThreadsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryId = searchParams.get('category_id') || '';
  const creatorParam = (searchParams.get('creator') || searchParams.get('creatorId') || searchParams.get('authorId') || '').replace(/^@+/, '');
  const isMine = creatorParam === 'self';
  const creatorId = isMine ? (user?.username || 'self') : creatorParam;
  const q = searchParams.get('q') || '';
  const requestedSort = searchParams.get('sort');
  const sort = SORTS.includes(requestedSort) ? requestedSort : 'new';
  const [query, setQuery] = useState(q);
  const [page, setPage] = useState(1);
  const limit = useResponsivePageSize({
    minItemWidth: 260,
    gap: 16,
    itemHeight: 260,
    minRows: 2,
    maxRows: 5,
    min: 6,
    max: 40,
  });
  const [form, setForm] = useState(EMPTY_THREAD);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState(null);
  const [busyKey, setBusyKey] = useState('');
  const [dialog, setDialog] = useState(null);
  const [edit, setEdit] = useState(EMPTY_THREAD);
  const [editErrors, setEditErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [rowOverrides, setRowOverrides] = useState({});
  const [removedIds, setRemovedIds] = useState([]);

  const loaders = useMemo(() => ({
    threads: (params, { signal }) => forum.listThreads(params, { signal }),
    categories: (params, { signal }) => forum.listCategories(params, { signal }),
  }), []);
  const params = useMemo(() => ({
    threads: {
      ...(categoryId ? { category_id: categoryId } : {}),
      ...(creatorId ? { creator: creatorId } : {}),
      ...(q ? { q } : {}),
      sort,
      page,
      limit,
    },
    categories: { page: 1, limit: 100 },
  }), [categoryId, creatorId, q, sort, page, limit]);
  const { sections, retry } = useAsyncSections(loaders, params);
  const threadSection = sections.threads;
  const categorySection = sections.categories;
  const categories = categorySection.data || EMPTY_ROWS;
  const rows = (threadSection.data || EMPTY_ROWS)
    .filter((row) => !removedIds.includes(String(row.id)))
    .map((row) => (rowOverrides[row.id] ? { ...row, ...rowOverrides[row.id] } : row));

  const canWrite = !!user && user.accountStatus === 'active';
  const canModerate = ['admin', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner'].some((role) => hasRole(user, role));
  const canManage = (row) => canWrite && (String(row.creatorId) === String(user.id) || canModerate);

  useEffect(() => { setQuery(q); }, [q]);
  useEffect(() => { setPage(1); }, [creatorId, categoryId]);

  const closeDialog = () => setDialog(null);
  const showStatus = (message, tone = 'success') => setStatus({ title: t('forum.statusTitle'), message, tone });

  const refresh = () => {
    setRowOverrides({});
    setRemovedIds([]);
    setPage(1);
    if (page === 1) retry('threads');
  };

  const applySearch = () => {
    const next = new URLSearchParams(searchParams);
    const value = query.trim();
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
    setPage(1);
  };

  const clearSearch = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setQuery('');
    setSearchParams(next, { replace: true });
    setPage(1);
  };

  const threadHref = (nextCategoryId, nextSort = sort, nextCreator = creatorParam) => {
    const next = new URLSearchParams();
    if (nextCategoryId) next.set('category_id', nextCategoryId);
    if (nextCreator) next.set('creatorId', nextCreator);
    if (q) next.set('q', q);
    if (nextSort && nextSort !== 'new') next.set('sort', nextSort);
    const query = next.toString();
    return `/forum/threads${query ? `?${query}` : ''}`;
  };

  const openCreate = () => {
    setForm(EMPTY_THREAD);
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
      await forum.createThread({ categoryId: Number(form.categoryId), title: form.title, threadBody: form.threadBody });
      setForm(EMPTY_THREAD);
      closeDialog();
      refresh();
      showStatus(t('forum.created'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const startEdit = (row) => {
    setEdit({ categoryId: String(row.categoryId), title: row.title || '', threadBody: row.threadBody || '' });
    setEditErrors({});
    setEditError('');
    setDialog({ type: 'edit', id: row.id });
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const id = dialog?.id;
    setBusyKey(`edit:${id}`);
    setEditErrors({});
    setEditError('');
    try {
      const updated = await forum.updateThread(id, { categoryId: Number(edit.categoryId), title: edit.title, threadBody: edit.threadBody });
      const next = updated?.data !== undefined ? updated.data : updated;
      setRowOverrides((current) => ({ ...current, [id]: next }));
      closeDialog();
      showStatus(t('forum.updated'));
    } catch (err) {
      setEditErrors(fieldErrors(err));
      setEditError(errorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const remove = async () => {
    const id = dialog?.id;
    setBusyKey(`delete:${id}`);
    try {
      await forum.removeThread(id);
      setRemovedIds((current) => [...current, String(id)]);
      closeDialog();
      refresh();
      showStatus(t('forum.deleted'));
    } catch (err) {
      closeDialog();
      showStatus(errorMessage(err), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const openModerate = (row, patch, action, label) => {
    setDialog({ type: 'moderate', id: row.id, patch, action, label });
  };

  const moderate = async () => {
    const id = dialog?.id;
    setBusyKey(`moderate:${id}:${dialog?.action}`);
    try {
      const result = await forum.moderateThread(id, dialog.patch);
      const updated = result?.data !== undefined ? result.data : result;
      setRowOverrides((current) => ({ ...current, [id]: updated }));
      closeDialog();
      showStatus(t('forum.threadUpdated'));
    } catch (err) {
      closeDialog();
      showStatus(errorMessage(err), 'error');
    } finally {
      setBusyKey('');
    }
  };

  const categoriesReady = !categorySection.loading && !categorySection.error;
  const categoryOptions = categoriesReady ? categories.map((category) => (
    <option key={category.id} value={category.id}>{category.categoryName}</option>
  )) : [];
  return (
    <>
      <FilterPagedGrid
        className="forum-layout"
        mainClassName="forum-main"
        filtersClassName="forum-filter-bar"
        header={<PageHeader eyebrow={t('ux.community')} title={t('forum.threadTitle')} />}
        rail={(
          <FilterRail
            title={t('forum.categorySidebar')}
            groups={[
              {
                key: 'categories',
                node: (
                  <PageState
                    loading={categorySection.loading}
                    error={categorySection.error}
                    onRetry={() => retry('categories')}
                    empty={!categories.length}
                    emptyText={t('forum.emptyCategories')}
                  >
                    <div className="chip-row ui-chip-row">
                      <FilterLink active={!categoryId} to={threadHref('')}>
                        {t('forum.allCategories')}
                      </FilterLink>
                      {categoriesReady && categories.map((category) => (
                        <FilterLink
                          key={category.id}
                          active={String(category.id) === String(categoryId)}
                          to={threadHref(category.id)}
                        >
                          {category.categoryName}
                        </FilterLink>
                      ))}
                    </div>
                  </PageState>
                ),
              },
              {
                label: t('forum.sort'),
                items: SORTS.map((value) => ({
                  key: value,
                  label: t(`forum.sortOptions.${value}`),
                  to: threadHref('', value),
                  active: !categoryId && sort === value,
                })),
              },
            ]}
          />
        )}
        filters={(
          <>
            <InlineSearchBox
              label={t('forum.search')}
              value={query}
              disabled={threadSection.loading}
              onChange={setQuery}
              onApply={applySearch}
              onClear={clearSearch}
            />
            {user && (
              <Link className={isMine ? 'chip active' : 'chip'} to={isMine ? threadHref(categoryId, sort, '') : threadHref(categoryId, sort, 'self')}>
                {t('social.myThreads', 'My Threads')}
              </Link>
            )}
          </>
        )}
        state={(
          <>
            {canWrite && (
              <div className="actions">
                <button type="button" onClick={openCreate}>{t('forum.createThread')}</button>
              </div>
            )}
            <section className="card">
              <PageState
                loading={threadSection.loading}
                error={threadSection.error}
                empty={!rows.length}
                emptyText={t('forum.emptyThreads')}
                onRetry={() => retry('threads')}
              >
                {() => (
                  <>
                    <div className="quick-grid thread-list">
                      {rows.map((row) => {
                        const date = formatDate(row.createdAt, i18n.language);
                        const preview = String(row.threadBody).replace(/<[^>]*>/g, ' ');
                        return (
                          <article className="thread-card" key={row.id}>
                            <h3><Link to={`/forum/threads/${row.id}`}><LimitedText>{row.title}</LimitedText></Link></h3>
                            {row.threadBody && <p className="clamp-two wrap-anywhere" title={typeof preview === 'string' ? preview : undefined}>{preview}</p>}
                            <div className="thread-meta">
                              <AuthorLink author={row.author} authorId={row.creatorId} compact />
                              <span>{t('forum.category')}: {categories.find((category) => String(category.id) === String(row.categoryId))?.categoryName || row.categoryId}</span>
                              {date && <span>{date}</span>}
                              {row.isPinned && <StatusBadge tone="warning">{t('forum.pinned')}</StatusBadge>}
                              {row.isLocked && <StatusBadge tone="neutral">{t('forum.locked')}</StatusBadge>}
                              {row.moderationStatus && row.moderationStatus !== 'visible' && (
                                <StatusBadge tone={statusTone('post', row.moderationStatus)}>{t(`forum.postStatus.${row.moderationStatus}`)}</StatusBadge>
                              )}
                              <Link to={`/forum/threads/${row.id}`}><StatusBadge tone="info">{t('ux.openThread')}</StatusBadge></Link>
                              {canWrite && String(row.creatorId) !== String(user.id) && (
                                <ReportLink
                                  targetType="forum_thread"
                                  targetId={row.id}
                                  reportedUser={row.author?.username}
                                  reportedUserId={row.creatorId}
                                  ownerId={row.creatorId}
                                  className="link"
                                />
                              )}
                            </div>
                            {canManage(row) && (
                              <div className="actions">
                                <button type="button" className="ghost" onClick={() => startEdit(row)}>{t('common.edit')}</button>
                                <button type="button" className="ghost" onClick={() => setDialog({ type: 'delete', id: row.id })}>{t('common.delete')}</button>
                                {canModerate && (
                                  <>
                                    <button
                                      type="button"
                                      className="ghost"
                                      onClick={() => openModerate(row, { isPinned: !row.isPinned }, 'pin', row.isPinned ? t('forum.unpin') : t('forum.pin'))}
                                    >
                                      {row.isPinned ? t('forum.unpin') : t('forum.pin')}
                                    </button>
                                    <button
                                      type="button"
                                      className="ghost"
                                      onClick={() => openModerate(row, { isLocked: !row.isLocked }, 'lock', row.isLocked ? t('forum.unlock') : t('forum.lock'))}
                                    >
                                      {row.isLocked ? t('forum.unlock') : t('forum.lock')}
                                    </button>
                                    <button
                                      type="button"
                                      className="ghost"
                                      onClick={() => openModerate(
                                        row,
                                        { moderationStatus: row.moderationStatus === 'hidden' ? 'visible' : 'hidden' },
                                        'status',
                                        row.moderationStatus === 'hidden' ? t('forum.show') : t('forum.hide'),
                                      )}
                                    >
                                      {row.moderationStatus === 'hidden' ? t('forum.show') : t('forum.hide')}
                                    </button>
                                    <button
                                      type="button"
                                      className="ghost"
                                      onClick={() => openModerate(row, { moderationStatus: 'removed' }, 'remove', t('forum.remove'))}
                                    >
                                      {t('forum.remove')}
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                    <Pagination meta={threadSection.meta} onChange={(next) => setPage(next.page)} />
                  </>
                )}
              </PageState>
            </section>
          </>
        )}
      />

      <Modal
        open={dialog?.type === 'create'}
        onClose={closeDialog}
        title={t('forum.createThread')}
        closeLabel={t('common.close')}
        size="wide"
      >
        <form onSubmit={create}>
          <Field as="select" label={t('forum.category')} value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} error={errors.categoryId} required>
            <option value="">{t('forum.category')}</option>
            {categoryOptions}
          </Field>
          <Field label={t('forum.titleField')} value={form.title} maxLength={255} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} required />
          <Field as="textarea" rows={5} label={t('forum.body')} value={form.threadBody} onChange={(e) => setForm({ ...form, threadBody: e.target.value })} error={errors.threadBody} required />
          {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
          <div className="actions">
            <button disabled={!categoriesReady || busyKey === 'create'}>{busyKey === 'create' ? t('common.saving') : t('forum.createThread')}</button>
            <button type="button" className="ghost" onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={dialog?.type === 'edit'}
        onClose={closeDialog}
        title={t('forum.editThread')}
        closeLabel={t('common.close')}
        size="wide"
      >
        <form onSubmit={saveEdit}>
          <Field as="select" label={t('forum.category')} value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })} error={editErrors.categoryId} required>
            <option value="">{t('forum.category')}</option>
            {categoryOptions}
          </Field>
          <Field label={t('forum.titleField')} value={edit.title} maxLength={255} onChange={(e) => setEdit({ ...edit, title: e.target.value })} error={editErrors.title} required />
          <Field as="textarea" rows={5} label={t('forum.body')} value={edit.threadBody} onChange={(e) => setEdit({ ...edit, threadBody: e.target.value })} error={editErrors.threadBody} required />
          {editError && <InlineAlert tone="error">{editError}</InlineAlert>}
          <div className="actions">
            <button disabled={busyKey === `edit:${dialog?.id}`}>{busyKey === `edit:${dialog?.id}` ? t('common.saving') : t('common.save')}</button>
            <button type="button" className="ghost" onClick={closeDialog}>{t('common.cancel')}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onClose={closeDialog}
        onConfirm={remove}
        title={t('forum.deleteThread')}
        message={t('forum.confirmDelete')}
        confirmLabel={t('common.delete')}
        tone="error"
        busy={busyKey === `delete:${dialog?.id}`}
      />
      <ConfirmDialog
        open={dialog?.type === 'moderate'}
        onClose={closeDialog}
        onConfirm={moderate}
        title={dialog?.label || t('forum.threadUpdated')}
        message={dialog?.label ? `${dialog.label} ${t('forum.confirmAction')}` : t('forum.confirmAction')}
        confirmLabel={dialog?.label || t('common.confirm')}
        busy={busyKey === `moderate:${dialog?.id}:${dialog?.action}`}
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
