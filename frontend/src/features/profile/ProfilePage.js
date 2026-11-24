import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { moderation, uploads, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import { Avatar, InlineAlert } from '../../components/ui';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  const [form, setForm] = useState({ displayName: user?.displayName || '', bio: user?.bio || '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [violation, setViolation] = useState(null);
  const file = useRef(null);

  useEffect(() => {
    if (!user?.id) return undefined;
    let active = true;
    moderation.myViolations()
      .then((result) => { if (active) setViolation(result?.data ?? result); })
      .catch(() => {});
    return () => { active = false; };
  }, [user?.id]);

  const save = async (e) => {
    e.preventDefault();
    setMsg(''); setError(''); setErrors({}); setSaving(true);
    try {
      const result = await users.updateMe(form);
      setUser(result?.data ?? result);
      setMsg(t('saved'));
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally { setSaving(false); }
  };

  const upload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setMsg(''); setError(''); setUploading(true);
    try {
      const signed = await uploads.presign({ kind: 'avatar', contentType: f.type, size: f.size });
      const p = signed?.data ?? signed;
      const put = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: f });
      if (!put.ok) throw new Error(`Storage returned ${put.status}`);
      const result = await users.updateAvatar({ key: p.key });
      setUser(result?.data ?? result);
      setMsg(t('saved'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  };

  return (
    <div className="card account-profile">
      <h1>{t('profile.title')}</h1>
      {violation?.count > 0 && (
        <InlineAlert tone="warning">
          <strong>{t('profile.violationTitle')}</strong>{' '}
          {t('profile.violationText', { count: violation.count, recent: violation.recent })}
          {violation.latest && (
            <span>
              {' '}{t('profile.violationAction', {
                action: t(`moderation.actionTaken.${violation.latest.actionTaken}`),
                category: t(`moderation.categoryLabel.${violation.latest.category}`),
              })}
            </span>
          )}
        </InlineAlert>
      )}
      <div className="profile-head">
        <Avatar name={user?.displayName || user?.username || ''} src={user?.avatarUrl} />
        <div>
          <strong>@{user?.username || ''}</strong>
          <div className="muted">{user?.email} · {t('profile.role')}: {user?.role}</div>
          <label className="link">
            {uploading ? t('profile.uploading') : t('profile.avatar')}
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} disabled={uploading} />
          </label>
        </div>
      </div>
      <form onSubmit={save}>
        <Field label={t('profile.displayName')} value={form.displayName} maxLength={100} onChange={(e) => setForm({ ...form, displayName: e.target.value })} error={errors.displayName} />
        <Field as="textarea" rows={4} label={t('profile.bio')} value={form.bio} maxLength={1000} onChange={(e) => setForm({ ...form, bio: e.target.value })} error={errors.bio} />
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        <button disabled={saving || uploading}>{saving ? t('common.saving') : t('save')}</button>
      </form>
    </div>
  );
}
