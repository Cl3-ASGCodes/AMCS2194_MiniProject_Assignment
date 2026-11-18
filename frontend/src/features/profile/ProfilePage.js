import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const { t } = useTranslation();
  const [form, setForm] = useState({ displayName: user.displayName || '', bio: user.bio || '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const file = useRef();

  const save = async (e) => {
    e.preventDefault();
    setMsg(''); setError('');
    try { setUser((await api.patch('/users/me', form)).data.data); setMsg(t('saved')); } catch (err) { setError(errorMessage(err)); }
  };

  // presign -> PUT straight to storage -> tell the API which key to use (it re-checks the key is yours)
  const upload = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    setUploading(true); setError('');
    try {
      const { data } = await api.post('/uploads/presign', { kind: 'avatar', contentType: f.type, size: f.size });
      const p = data.data;
      const put = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: f });
      if (!put.ok) throw new Error(`Storage returned ${put.status}`);
      setUser((await api.put('/users/me/avatar', { key: p.key })).data.data);
    } catch (err) { setError(errorMessage(err)); } finally { setUploading(false); if (file.current) file.current.value = ''; }
  };

  return (
    <div className="card">
      <h1>{t('profile.title')}</h1>
      <div className="profile-head">
        {user.avatarUrl ? <img className="avatar" src={user.avatarUrl} alt="" /> : <div className="avatar ph">{user.username[0].toUpperCase()}</div>}
        <div>
          <strong>@{user.username}</strong>
          <div className="muted">{user.email} · {t('profile.role')}: {user.role}</div>
          <label className="link">{uploading ? t('profile.uploading') : t('profile.avatar')}<input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} /></label>
        </div>
      </div>
      <form onSubmit={save}>
        <Field label={t('profile.displayName')} value={form.displayName} maxLength={100} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
        <Field as="textarea" rows={4} label={t('profile.bio')} value={form.bio} maxLength={1000} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        {error && <p className="err">{error}</p>}
        {msg && <p className="ok">{msg}</p>}
        <button>{t('save')}</button>
      </form>
    </div>
  );
}
