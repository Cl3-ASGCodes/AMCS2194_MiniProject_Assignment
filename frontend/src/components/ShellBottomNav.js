import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';
import { EXACT_NAV_PATHS } from '../config/navigation';

const bottomLinkClass = ({ isActive }) => (isActive ? 'shell-bottom-link active' : 'shell-bottom-link');

export default function ShellBottomNav({ links, onMenu, menuOpen = false }) {
  const { t } = useTranslation();

  return (
    <nav className="shell-bottom-nav" aria-label={t('ux.primaryNav')}>
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={EXACT_NAV_PATHS.has(link.to)}
          className={bottomLinkClass}
        >
          <Icon name={link.icon || 'chevronRight'} size={20} />
          <span>{link.label}</span>
        </NavLink>
      ))}
      {onMenu && (
        <button
          type="button"
          className={menuOpen ? 'shell-bottom-link shell-bottom-menu active' : 'shell-bottom-link shell-bottom-menu'}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={onMenu}
        >
          <Icon name="menu" size={20} />
          <span>{t('ux.menu')}</span>
        </button>
      )}
    </nav>
  );
}
