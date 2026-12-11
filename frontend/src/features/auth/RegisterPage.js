import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';
import { InlineAlert } from '../../components/ui';
import AuthShell from './AuthShell';

// Mirror the backend rules (backend/src/modules/auth/auth.schema.js) so the
// user gets a specific prompt per field instead of a generic server error.
const RESERVED_USERNAMES = ['admin', 'administrator', 'root', 'support', 'system', 'moderator', 'staff', 'null', 'undefined', 'me'];
const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const fieldError = (t, name, rawValue) => {
  const value = String(rawValue ?? '');
  if (name === 'username') {
    const username = value.trim();
    if (!username) return t('auth.usernameRequired', 'Username is required.');
    if (!USERNAME_RE.test(username)) return t('auth.usernameInvalid', 'Username must be 3–30 characters: letters, numbers, or underscores only.');
    if (RESERVED_USERNAMES.includes(username.toLowerCase())) return t('auth.usernameReserved', 'That username is reserved. Please choose another.');
    return '';
  }
  if (name === 'email') {
    const email = value.trim();
    if (!email) return t('auth.emailRequired', 'Email is required.');
    if (email.length > 255 || !EMAIL_RE.test(email)) return t('auth.emailInvalid', 'Please enter a valid email address.');
    return '';
  }
  if (name === 'password') {
    if (!value) return t('auth.passwordRequired', 'Password is required.');
    if (value.length < 8) return t('auth.passwordShort', 'Password must be at least 8 characters.');
    if (value.length > 128) return t('auth.passwordTooLong', 'Password must be 128 characters or fewer.');
    return '';
  }
  return '';
};

const validateForm = (t, values) => {
  const errors = {};
  ['username', 'email', 'password'].forEach((name) => {
    const message = fieldError(t, name, values[name]);
    if (message) errors[name] = message;
  });
  return errors;
};

export default function RegisterPage() {
  const { register } = useAuth();
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const revalidateField = (name, value, currentErrors) => {
    if (!currentErrors[name]) return currentErrors;
    const message = fieldError(t, name, value);
    const next = { ...currentErrors };
    if (message) next[name] = message;
    else delete next[name];
    return next;
  };

  const set = (name) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      const next = revalidateField(name, value, prev);
      if (!Object.keys(next).length) setError('');
      return next;
    });
  };

  const blur = (name) => () => {
    setErrors((prev) => {
      const message = fieldError(t, name, form[name]);
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm(t, form);
    if (Object.keys(validationErrors).length) {
      setErrors(validationErrors);
      setError(t('auth.fixRegistrationErrors', 'Please complete the highlighted fields to create your account.'));
      const firstInvalid = ['username', 'email', 'password'].find((name) => validationErrors[name]);
      document.getElementById(`register-${firstInvalid}`)?.focus();
      return;
    }
    setBusy(true); setError(''); setErrors({});
    try { await register({ ...form, username: form.username.trim(), email: form.email.trim(), language: i18n.resolvedLanguage }); nav('/', { replace: true }); }
    catch (err) { setErrors(fieldErrors(err)); setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <form className="card narrow" onSubmit={submit} aria-busy={busy} noValidate>
        <h1>{t('auth.registerTitle')}</h1>
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        <Field id="register-username" label={t('username')} value={form.username} onChange={set('username')} onBlur={blur('username')} error={errors.username} autoComplete="username" disabled={busy} required />
        <Field id="register-email" label={t('email')} type="email" value={form.email} onChange={set('email')} onBlur={blur('email')} error={errors.email} autoComplete="email" disabled={busy} required />
        <Field id="register-password" label={t('password')} type="password" value={form.password} onChange={set('password')} onBlur={blur('password')} error={errors.password} autoComplete="new-password" disabled={busy} required />
        <button disabled={busy}>{t('auth.registerBtn')}</button>
        <p className="muted">{t('auth.haveAccount')} <Link to="/login">{t('nav.login')}</Link></p>
      </form>
    </AuthShell>
  );
}
