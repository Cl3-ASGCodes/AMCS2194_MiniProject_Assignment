import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import ConfirmButton from '../../components/ConfirmButton';
import CountryField from '../../components/CountryField';
import Field from '../../components/Field';
import { FormNotice, InlineAlert } from '../../components/ui';
import { LANGUAGES } from '../../i18n';

export default function SettingsPage() {
  const { user, setUser, applySession } = useAuth();
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({
    language: user?.language, country: user?.country || '', birthDate: user?.birthDate || '', tutorialDismissed: user?.tutorialDismissed,
    landingPage: user?.landingPageConfig?.defaultPage || 'home',
  });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [pw, setPw] = useState({ current: '', next: '' });
  const [delPw, setDelPw] = useState('');
  const [delError, setDelError] = useState('');
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setMsg(''); setErrors({}); setSaving(true);
    try {
      const body = { language: form.language, tutorialDismissed: form.tutorialDismissed, country: form.country || null, birthDate: form.birthDate || null };
      await users.updateSettings(body);
      const result = await users.updateMe({
        landingPageConfig: { ...(user?.landingPageConfig || {}), defaultPage: form.landingPage },
      });
      setUser(result?.data ?? result);
      i18n.changeLanguage(form.language);
      setMsg(t('saved'));
    } catch (err) {
      setErrors({ ...fieldErrors(err), _: errorMessage(err) });
    } finally { setSaving(false); }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setMsg(''); setErrors({}); setChangingPassword(true);
    try {
      const result = await users.changePassword({ currentPassword: pw.current, newPassword: pw.next });
      applySession(result?.data ?? result);
      setPw({ current: '', next: '' }); setMsg(t('saved'));
    } catch (err) {
      setErrors({ ...fieldErrors(err), _: errorMessage(err) });
    } finally { setChangingPassword(false); }
  };

  const remove = async () => {
    setDelError(''); setDeleting(true);
    try {
      await users.deleteAccount({ password: delPw });
      window.location.assign('/');
    } catch (err) {
      setDelError(errorMessage(err));
    } finally { setDeleting(false); }
  };

  return (
    <div className="settings-layout">
      <form className="card" onSubmit={save}>
        <h1>{t('profile.settingsTitle')}</h1>
        <div className="form-grid">
          <Field as="select" label={t('language')} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
            {LANGUAGES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </Field>
          <CountryField value={form.country} onChange={(country) => setForm({ ...form, country })} error={errors.country} />
          <Field label={t('profile.birthDate')} type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} error={errors.birthDate} />
          <Field as="select" label={t('landingPage.title')} value={form.landingPage} onChange={(e) => setForm({ ...form, landingPage: e.target.value })}>
            <option value="home">{t('landingPage.home')}</option>
            <option value="profile">{t('landingPage.profile')}</option>
            <option value="settings">{t('landingPage.settings')}</option>
            <option value="reports">{t('landingPage.reports')}</option>
          </Field>
        </div>
        <p className="muted">{t('landingPage.help')}</p>
        <label className="check"><input type="checkbox" checked={Boolean(form.tutorialDismissed)} onChange={(e) => setForm({ ...form, tutorialDismissed: e.target.checked })} /> {t('profile.tutorial')}</label>
        {errors._ && <InlineAlert tone="error">{errors._}</InlineAlert>}
        <FormNotice message={msg} />
        <div className="form-actions"><button disabled={saving || changingPassword || deleting}>{saving ? t('common.saving') : t('save')}</button></div>
      </form>

      <form className="card" onSubmit={changePassword}>
        <h2>{t('password')}</h2>
        <Field label={t('password')} type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} error={errors.currentPassword} autoComplete="current-password" required />
        <Field label={t('auth.newPassword')} type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} error={errors.newPassword} autoComplete="new-password" minLength={8} required />
        <button disabled={saving || changingPassword || deleting}>{changingPassword ? t('common.saving') : t('save')}</button>
      </form>

      <form className="card danger settings-danger" onSubmit={(e) => e.preventDefault()}>
        <h2>{t('profile.dangerTitle')}</h2>
        <p className="muted">{t('profile.dangerText')}</p>
        <Field label={t('profile.confirmPassword')} type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} required />
        {delError && <InlineAlert tone="error">{delError}</InlineAlert>}
        <ConfirmButton onClick={remove} message={t('common.confirmDelete')} disabled={saving || changingPassword || deleting}>{deleting ? t('common.busy') : t('profile.deleteBtn')}</ConfirmButton>
      </form>
    </div>
  );
}
