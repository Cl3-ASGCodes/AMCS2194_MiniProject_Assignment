import { useTranslation } from 'react-i18next';
import { ROLE_LABELS } from '../auth/AuthContext';
import useDevRoleLogin from '../auth/useDevRoleLogin';
import { InlineAlert, StatusBadge } from './ui';

const isEnabled = () => process.env.NODE_ENV !== 'production'
  && process.env.REACT_APP_ENABLE_DEV_ROLE_SWITCHER === '1';

export default function DevRoleSwitcher() {
  const { t } = useTranslation();
  const { roles, busyRole, error, signedInAs, loginAsRole, landing, currentRoles = [] } = useDevRoleLogin();

  if (!isEnabled()) return null;

  return (
    <details className="dev-login" data-testid="dev-login" title={t('dev.hint')}>
      <summary className="dev-login-summary">
        <StatusBadge tone="info">{t('dev.label')}</StatusBadge>
        {signedInAs && <span className="dev-login-current">{t('dev.signedInAs', { role: t(`dev.roles.${signedInAs}`) })}</span>}
      </summary>
      <div className="dev-login-panel">
        <p className="dev-login-hint">{t('dev.hintLong')}</p>
        {currentRoles.length > 0 && (
          <p className="dev-login-roles">
            {t('dev.currentRoles')}: {currentRoles.map((role) => t(ROLE_LABELS[role] || `roles.${role}`)).join(', ')}
          </p>
        )}
        <div className="dev-login-buttons">
          {roles.map((role) => (
            <button
              key={role}
              type="button"
              className="ghost"
              disabled={Boolean(busyRole)}
              aria-busy={busyRole === role}
              onClick={() => loginAsRole(role)}
            >
              {busyRole === role ? t('common.loading') : t('dev.switchTo', { role: t(`dev.roles.${role}`) })}
            </button>
          ))}
        </div>
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {signedInAs && !error && <InlineAlert tone="success">{t('dev.switched', { role: t(`dev.roles.${signedInAs}`) })}</InlineAlert>}
        <p className="dev-login-route">{t('dev.landing', { path: landing[signedInAs || 'user'] })}</p>
      </div>
    </details>
  );
}
