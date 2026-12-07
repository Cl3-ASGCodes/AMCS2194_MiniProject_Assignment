import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage, fieldErrors } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { LANGUAGES } from '../../i18n';
import Field from '../../components/Field';

export default function SettingsPage() {
  const { user, setUser, applySession } = useAuth();
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({
    language: user.language, country: user.country || '', birthDate: user.birthDate || '', tutorialDismissed: user.tutorialDismissed,
    landingPage: user.landingPageConfig?.defaultPage || 'home',
  });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [delPw, setDelPw] = useState('');
  const [delError, setDelError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setMsg(''); setErrors({});
    try {
      const body = { language: form.language, tutorialDismissed: form.tutorialDismissed, country: form.country || null, birthDate: form.birthDate || null, landingPage: form.landingPage };
      setUser((await api.patch('/users/me/settings', body)).data.data);
      i18n.changeLanguage(form.language);
      setMsg(t('saved'));
    } catch (err) { setErrors({ ...fieldErrors(err), _: errorMessage(err) }); }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setMsg(''); setErrors({});
    try {
      applySession((await api.post('/auth/change-password', { currentPassword: pw.current, newPassword: pw.next })).data.data);
      setPw({ current: '', next: '' }); setMsg(t('saved'));
    } catch (err) { setErrors({ ...fieldErrors(err), _: errorMessage(err) }); }
  };

  const remove = async (e) => {
    e.preventDefault();
    setDelError('');
    try {
      await api.delete('/users/me', { data: { password: delPw } });
      window.location.assign('/'); // full reload clears every in-memory token and cached state
    } catch (err) { setDelError(errorMessage(err)); }
  };

  return (
    <>
      <form className="card" onSubmit={save}>
        <h1>{t('profile.settingsTitle')}</h1>
        <Field as="select" label={t('language')} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
          {LANGUAGES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </Field>
        <Field label={t('profile.country')} value={form.country} maxLength={2} onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase() })} error={errors.country} />
        <Field label={t('profile.birthDate')} type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} error={errors.birthDate} />
        <Field as="select" label={t('landingPage.title')} value={form.landingPage} onChange={(e) => setForm({ ...form, landingPage: e.target.value })}>
          <option value="home">{t('landingPage.home')}</option>
          <option value="profile">{t('landingPage.profile')}</option>
          <option value="settings">{t('landingPage.settings')}</option>
          <option value="reports">{t('landingPage.reports')}</option>
        </Field>
        <p className="muted">{t('landingPage.help')}</p>
        <label className="check"><input type="checkbox" checked={form.tutorialDismissed} onChange={(e) => setForm({ ...form, tutorialDismissed: e.target.checked })} /> {t('profile.tutorial')}</label>
        {errors._ && <p className="err">{errors._}</p>}
        {msg && <p className="ok">{msg}</p>}
        <button>{t('save')}</button>
      </form>

      <form className="card" onSubmit={changePassword}>
        <h2>{t('password')}</h2>
        <Field label={t('password')} type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />
        <Field label={t('auth.newPassword')} type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} error={errors.newPassword} autoComplete="new-password" minLength={8} required />
        <button>{t('save')}</button>
      </form>

      <form className="card danger" onSubmit={remove}>
        <h2>{t('profile.dangerTitle')}</h2>
        <p className="muted">{t('profile.dangerText')}</p>
        <Field label={t('profile.confirmPassword')} type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} required />
        {delError && <p className="err">{delError}</p>}
        <button className="danger-btn">{t('profile.deleteBtn')}</button>
      </form>
    </>
  );
}
