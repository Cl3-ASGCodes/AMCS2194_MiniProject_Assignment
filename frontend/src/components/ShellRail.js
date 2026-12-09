import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';
import { EXACT_NAV_PATHS, railLinkClass } from '../config/navigation';

const APP_VERSION = process.env.REACT_APP_VERSION || '1.0.0';

export default function ShellRail({ groups }) {
  const { t } = useTranslation();

  return (
    <aside className="shell-rail">
      <Link to="/" className="shell-rail-brand" aria-label={t('appName')}>
        <span className="shell-rail-logo"><Icon name="sparkles" size={20} /></span>
        <span className="shell-rail-brand-text">{t('appName')}</span>
      </Link>
      <nav className="shell-rail-nav" aria-label={t('ux.primaryNav')}>
        {groups.map((group) => (
          <div className="shell-rail-group" key={group.key}>
            <span className="shell-rail-label">
              <Icon name={group.icon || 'menu'} size={14} />
              {group.label}
            </span>
            {group.links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={EXACT_NAV_PATHS.has(link.to)}
                title={link.label}
                aria-label={link.label}
                className={railLinkClass}
              >
                <Icon name={link.icon || 'chevronRight'} size={18} />
                <span>{link.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div
        className="shell-rail-footer"
        title={t('ux.buildStatus', 'All systems operational')}
        aria-label={t('ux.buildStatus', 'All systems operational')}
      >
        <span className="shell-rail-footer-dot" aria-hidden="true" />
        <span className="shell-rail-footer-text">{t('ux.buildLabel', 'Build')} {APP_VERSION}</span>
      </div>
    </aside>
  );
}
