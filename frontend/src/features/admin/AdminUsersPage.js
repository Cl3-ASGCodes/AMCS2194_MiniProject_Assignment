import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorCode, errorMessage, fieldErrors } from '../../api/client';
import { admin, forum, users } from '../../api/modules';
import { ROLE_LABELS, useAuth } from '../../auth/AuthContext';
import { STATUS_META, STATUS_VALUES, statusLabel, statusTone } from '../../config/status';
import ConfirmButton from '../../components/ConfirmButton';
import Field from '../../components/Field';
import PageState from '../../components/PageState';
import PagedState from '../../components/PagedState';
import { useToast } from '../../components/Toast';
import { ChipFilter, DataTable, FilterPagedTable, FormNotice, InlineAlert, Modal, PageHeader, StatusBadge, StatusDialog, StatusLine, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';

const GRANTABLE_ROLES = ['creator', 'moderator', 'post_moderator', 'forum_moderator', 'forum_owner', 'admin'];
const FORUM_ROLES = ['forum_moderator', 'forum_owner'];
const DEFAULT_ELIGIBILITY = { minAgeDays: 30, minApprovedPosts: 50 };
const EMPTY_ROLE_FORM = { roleName: 'creator', scopeId: '', ...DEFAULT_ELIGIBILITY };

export default function AdminUsersPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { notify } = useToast();
  const [listQuery, setListQuery] = useState('');
  const [listStatus, setListStatus] = useState('');
  const [listRole, setListRole] = useState('');
  const [listPage, setListPage] = useState(1);
  const limit = useResponsivePageSize({
    fixedColumns: 1,
    itemHeight: 64,
    gap: 0,
    minRows: 6,
    maxRows: 16,
    min: 10,
    max: 60,
  });
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusValue, setStatusValue] = useState('active');
  const [statusBusy, setStatusBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [username, setUsername] = useState('');
  const [resolved, setResolved] = useState(null);
  const [searched, setSearched] = useState(false);
  const [looking, setLooking] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [status, setStatus] = useState('');
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [grants, setGrants] = useState([]);
  const [roleForm, setRoleForm] = useState(EMPTY_ROLE_FORM);
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleError, setRoleError] = useState('');
  const [roleErrorTone, setRoleErrorTone] = useState('error');
  const [roleMsg, setRoleMsg] = useState('');

  const { sections: categorySections, retry: retryCategories } = useAsyncSections(
    { categories: forum.listCategories },
    { page: 1, limit: 100 },
    { formatError: (err) => errorMessage(err) },
  );
  const categories = Array.isArray(categorySections.categories.data) ? categorySections.categories.data : [];

  const { sections: listSections, loadSection: reloadUsers, retry: retryUsers } = useAsyncSections(
    { users: admin.listUsers },
    {
      q: listQuery || undefined,
      accountStatus: listStatus || undefined,
      role: listRole || undefined,
      page: listPage,
      limit,
    },
    { formatError: (err) => errorMessage(err) },
  );
  const userRows = pagedRows(listSections.users.data);

  const self = Boolean(resolved && user && String(resolved.id) === String(user.id));
  const roleLabel = (value) => t(ROLE_LABELS[value] || 'roles.user');
  const userColumns = [
    { key: 'username', label: t('admin.lookupUsername'), render: (row) => <strong className="wrap-anywhere">{row.username}</strong> },
    { key: 'email', label: t('admin.email'), className: 'wrap-anywhere' },
    { key: 'role', label: t('admin.role'), render: (row) => roleLabel(row.role) },
    {
      key: 'accountStatus',
      label: t('admin.status'),
      render: (row) => (
        <StatusBadge tone={statusTone('user', row.accountStatus)}>{statusLabel(t, 'user', row.accountStatus) || row.accountStatus}</StatusBadge>
      ),
    },
    {
      key: 'actions',
      label: t('common.actions'),
      render: (row) => (
        <button
          type="button"
          className="ghost"
          disabled={statusBusy || (user && String(row.id) === String(user.id))}
          onClick={() => openStatusDialog(row)}
        >
          {t('admin.changeStatus')}
        </button>
      ),
    },
  ];

  const loadGrants = useCallback(async (userId) => {
    try {
      const result = await admin.listUserRoles(userId);
      setGrants(Array.isArray(result?.data) ? result.data : []);
    } catch (err) {
      setGrants([]);
      setRoleError(errorMessage(err));
      setRoleErrorTone('error');
    }
  }, []);

  const runLookup = async () => {
    setLookupError('');
    setError('');
    setMsg('');
    setFields({});
    setResolved(null);
    setStatus('');
    setGrants([]);
    setRoleError('');
    setRoleMsg('');
    setSearched(true);
    if (!username.trim()) {
      setLookupError(t('common.required'));
      return;
    }
    setLooking(true);
    try {
      const res = await users.getByUsername(username.trim());
      const found = res?.data || res;
      if (found?.id) {
        setResolved({
          id: found.id,
          username: found.username,
          role: found.role,
          roles: found.roles || [found.role].filter(Boolean),
          accountStatus: found.accountStatus,
        });
        await loadGrants(found.id);
      }
    } catch (err) {
      setLookupError(errorMessage(err));
      setFields(fieldErrors(err));
    } finally {
      setLooking(false);
    }
  };

  const lookup = (event) => {
    event.preventDefault();
    runLookup();
  };

  const change = async (event) => {
    event.preventDefault();
    setError('');
    setMsg('');
    setFields({});
    if (!resolved || self) return;
    if (!STATUS_VALUES.user.includes(status)) {
      setFields({ accountStatus: t('common.required') });
      return;
    }
    setBusy(true);
    try {
      await admin.setUserStatus(resolved.id, status);
      setMsg(t('admin.statusChanged'));
      setResolved((current) => current && { ...current, accountStatus: status });
    } catch (err) {
      setError(errorMessage(err));
      setFields(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const openStatusDialog = (row) => {
    setStatusTarget(row);
    setStatusValue(STATUS_VALUES.user.includes(row.accountStatus) ? row.accountStatus : 'active');
  };

  const confirmStatus = async () => {
    const target = statusTarget;
    if (!target) return;
    setStatusBusy(true);
    try {
      await admin.setUserStatus(target.id, statusValue);
      setStatusTarget(null);
      setNotice({ message: t('admin.statusChanged'), tone: 'success' });
      notify(t('admin.statusChanged'), 'success');
      setResolved((current) => current && String(current.id) === String(target.id)
        ? { ...current, accountStatus: statusValue }
        : current);
      await reloadUsers('users', true);
    } catch (err) {
      setNotice({ message: errorMessage(err), tone: 'error' });
      notify(errorMessage(err), 'error');
    } finally {
      setStatusBusy(false);
    }
  };

  const grantRole = async (event) => {
    event.preventDefault();
    if (!resolved || self) return;
    const roleName = roleForm.roleName;
    const body = { roleName };
    if (FORUM_ROLES.includes(roleName)) {
      if (!roleForm.scopeId) {
        setRoleError(t('admin.forumScopeRequired'));
        setRoleErrorTone('warning');
        return;
      }
      body.scopeType = 'forum_category';
      body.scopeId = Number(roleForm.scopeId);
    }
    if (roleName === 'post_moderator') {
      body.eligibility = {
        minAgeDays: Math.max(DEFAULT_ELIGIBILITY.minAgeDays, Number(roleForm.minAgeDays) || DEFAULT_ELIGIBILITY.minAgeDays),
        minApprovedPosts: Math.max(DEFAULT_ELIGIBILITY.minApprovedPosts, Number(roleForm.minApprovedPosts) || DEFAULT_ELIGIBILITY.minApprovedPosts),
      };
    }
    setRoleBusy(true);
    setRoleError('');
    setRoleMsg('');
    try {
      await admin.grantUserRole(resolved.id, body);
      setRoleMsg(t('admin.roleGranted'));
      await loadGrants(resolved.id);
    } catch (err) {
      setRoleError(errorCode(err) === 'ELIGIBILITY_FAILED' ? t('admin.eligibilityFailed') : errorMessage(err));
      setRoleErrorTone('error');
    } finally {
      setRoleBusy(false);
    }
  };

  const revokeRole = async (grant) => {
    if (!resolved || self) return;
    const body = { roleName: grant.roleName };
    if (grant.scopeType) {
      body.scopeType = grant.scopeType;
      body.scopeId = Number(grant.scopeId);
    }
    if (grant.roleName === 'forum_owner') body.confirm = true;
    setRoleBusy(true);
    setRoleError('');
    setRoleMsg('');
    try {
      await admin.revokeUserRole(resolved.id, body);
      setRoleMsg(t('admin.roleRevoked'));
      await loadGrants(resolved.id);
    } catch (err) {
      const code = errorCode(err);
      if (code === 'LAST_ADMIN_PROTECTED') {
        setRoleError(t('admin.lastAdminProtected'));
        setRoleErrorTone('warning');
      } else if (code === 'FORUM_WITHOUT_OWNER') {
        setRoleError(t('admin.forumWithoutOwner'));
        setRoleErrorTone('warning');
      } else {
        setRoleError(errorMessage(err));
        setRoleErrorTone('error');
      }
    } finally {
      setRoleBusy(false);
    }
  };

  return (
    <FilterPagedTable header={<PageHeader eyebrow={t('ux.manage')} title={t('admin.usersTitle')} />}>
      <section className="card">
        <div className="filter-grid">
          <Field label={t('admin.search')} value={listQuery} maxLength={200} onChange={(event) => { setListQuery(event.target.value); setListPage(1); }} />
          <Field as="select" label={t('admin.status')} value={listStatus} onChange={(event) => { setListStatus(event.target.value); setListPage(1); }}>
            <option value="">{t('admin.allStatuses')}</option>
            {STATUS_VALUES.userFilter.map((value) => (
              <option key={value} value={value}>{statusLabel(t, 'user', value) || value}</option>
            ))}
          </Field>
          <Field as="select" label={t('admin.role')} value={listRole} onChange={(event) => { setListRole(event.target.value); setListPage(1); }}>
            <option value="">{t('roles.user')}</option>
            <option value="user">{t('roles.user')}</option>
            <option value="admin">{t('roles.admin')}</option>
          </Field>
        </div>
        <PagedState
          loading={listSections.users.loading}
          error={listSections.users.error}
          onRetry={() => retryUsers('users')}
          empty={!userRows.length}
          emptyText={t('common.empty')}
          meta={listSections.users.meta}
          onPageChange={setListPage}
        >
          {() => (
            <>
              <DataTable
                className="admin-table ops-table"
                rowKey="id"
                columns={userColumns}
                rows={userRows}
                />
              </>
            )}
          </PagedState>
      </section>
      <form className="card" onSubmit={lookup}>
        <Field label={t('admin.lookupUsername')} value={username} onChange={(event) => setUsername(event.target.value)} error={fields.username} required />
        <button disabled={looking || busy}>{looking ? t('common.loading') : t('admin.lookup')}</button>
      </form>
      {searched && (
        <div className="card">
          <PageState loading={looking} error={lookupError} onRetry={runLookup} empty={!resolved} emptyText={t('admin.userNotFound')}>
            {resolved && (
              <>
                <form onSubmit={change}>
                  <div className="filter-grid">
                    <Field label={t('admin.userId')} value={resolved.id} readOnly />
                    <Field label={t('admin.lookupUsername')} value={resolved.username || ''} readOnly />
                    <Field label={t('admin.role')} value={resolved.role ? roleLabel(resolved.role) : ''} readOnly />
                    <Field label={t('admin.currentRoles')} value={(resolved.roles || []).map(roleLabel).join(', ')} readOnly />
                  </div>
                  {STATUS_META.user.keys[resolved.accountStatus] && (
                    <StatusLine>
                      <span className="muted">{t('admin.currentStatus')}:</span>
                      <StatusBadge tone={statusTone('user', resolved.accountStatus)}>{statusLabel(t, 'user', resolved.accountStatus)}</StatusBadge>
                    </StatusLine>
                  )}
                  <p className="muted">{t('admin.newStatus')}</p>
                  <ChipFilter
                    label={t('admin.newStatus')}
                    value={status}
                    onChange={setStatus}
                    options={STATUS_VALUES.user.map((value) => ({ value, label: statusLabel(t, 'user', value) }))}
                  />
                  {fields.accountStatus && <InlineAlert tone="error">{fields.accountStatus}</InlineAlert>}
                  {self && <InlineAlert tone="warning">{t('admin.selfChangeBlocked')}</InlineAlert>}
                  <FormNotice error={error} message={msg} />
                  <button disabled={busy || looking || self}>{busy ? t('common.saving') : t('admin.changeStatus')}</button>
                </form>
                <section className="role-manager">
                  <h3>{t('admin.roleManagement')}</h3>
                  <form onSubmit={grantRole}>
                    <div className="filter-grid">
                      <Field
                        as="select"
                        label={t('admin.roleName')}
                        value={roleForm.roleName}
                        onChange={(event) => setRoleForm({ ...roleForm, roleName: event.target.value })}
                      >
                        {GRANTABLE_ROLES.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
                      </Field>
                      {FORUM_ROLES.includes(roleForm.roleName) && (
                        <>
                          <Field
                            as="select"
                            label={t('admin.forumCategory')}
                            value={roleForm.scopeId}
                            disabled={categorySections.categories.loading}
                            onChange={(event) => setRoleForm({ ...roleForm, scopeId: event.target.value })}
                          >
                            <option value="">{t('forum.category')}</option>
                            {categories.map((category) => <option key={category.id} value={category.id}>{category.categoryName}</option>)}
                          </Field>
                          {categorySections.categories.error && (
                            <InlineAlert tone="error">
                              {categorySections.categories.error}
                              <button type="button" className="link" onClick={() => retryCategories('categories')}>{t('common.retry')}</button>
                            </InlineAlert>
                          )}
                        </>
                      )}
                      {roleForm.roleName === 'post_moderator' && (
                        <>
                          <Field
                            label={t('admin.minAgeDays')}
                            type="number"
                            min={DEFAULT_ELIGIBILITY.minAgeDays}
                            value={roleForm.minAgeDays}
                            onChange={(event) => setRoleForm({ ...roleForm, minAgeDays: event.target.value })}
                            help={t('admin.eligibilityHelp')}
                          />
                          <Field
                            label={t('admin.minApprovedPosts')}
                            type="number"
                            min={DEFAULT_ELIGIBILITY.minApprovedPosts}
                            value={roleForm.minApprovedPosts}
                            onChange={(event) => setRoleForm({ ...roleForm, minApprovedPosts: event.target.value })}
                          />
                        </>
                      )}
                    </div>
                    <button disabled={roleBusy || self}>{roleBusy ? t('common.saving') : t('admin.grantRole')}</button>
                  </form>
                  {grants.length ? (
                    <ul className="list">
                      {grants.map((grant) => (
                        <li key={grant.id}>
                          <strong>{roleLabel(grant.roleName)}</strong>
                          {grant.scopeType && <span className="muted"> · {grant.scopeType}: {grant.scopeId}</span>}
                          {grant.eligibility && <span className="muted"> · {grant.eligibility.minAgeDays}/{grant.eligibility.minApprovedPosts}</span>}
                          <div className="actions">
                            <ConfirmButton
                              message={grant.roleName === 'forum_owner' ? t('admin.forumOwnerRevokeWarning') : `${t('admin.revokeRole')}?`}
                              onClick={() => revokeRole(grant)}
                              disabled={roleBusy || self}
                            >
                              {t('admin.revokeRole')}
                            </ConfirmButton>
                          </div>
                          {grant.roleName === 'admin' && <InlineAlert tone="info">{t('admin.lastAdminWarning')}</InlineAlert>}
                          {grant.roleName === 'forum_owner' && (
                            <InlineAlert tone="warning">{t('admin.forumOwnerRevokeWarning')}</InlineAlert>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="muted">{t('admin.noGrants')}</p>}
                  {roleError && <InlineAlert tone={roleErrorTone}>{roleError}</InlineAlert>}
                  {roleMsg && <InlineAlert tone="success">{roleMsg}</InlineAlert>}
                </section>
              </>
            )}
          </PageState>
        </div>
      )}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={`${t('admin.changeStatus')}: ${statusTarget?.username || ''}`}
        closeLabel={t('common.close')}
        size="narrow"
        footer={(
          <>
            <button type="button" className="ghost" disabled={statusBusy} onClick={() => setStatusTarget(null)}>{t('common.cancel')}</button>
            <button type="button" disabled={statusBusy} onClick={confirmStatus}>{statusBusy ? t('common.saving') : t('admin.changeStatus')}</button>
          </>
        )}
      >
        <p className="muted">{t('admin.changeStatusConfirm')}</p>
        <Field as="select" label={t('admin.newStatus')} value={statusValue} onChange={(event) => setStatusValue(event.target.value)}>
          {STATUS_VALUES.user.map((value) => <option key={value} value={value}>{statusLabel(t, 'user', value)}</option>)}
        </Field>
      </Modal>
      <StatusDialog
        open={Boolean(notice)}
        onClose={() => setNotice(null)}
        title={t('admin.usersTitle')}
        message={notice?.message || ''}
        tone={notice?.tone || 'info'}
      />
    </FilterPagedTable>
  );
}
