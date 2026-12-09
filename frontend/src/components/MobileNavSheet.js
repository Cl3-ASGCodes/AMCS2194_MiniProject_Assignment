import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';
import { EXACT_NAV_PATHS } from '../config/navigation';

const commandLinkClass = ({ isActive }) => (isActive ? 'command-link active' : 'command-link');

// Full navigation parity on phones/tablets: lists every group from
// buildNavGroups (the same destinations as the desktop rail) in a sheet.
export default function MobileNavSheet({ open, onClose, onSearch, groups, signedIn = false }) {
  const { t } = useTranslation();
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="command-backdrop mobile-nav-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="command-sheet mobile-nav-sheet" role="dialog" aria-modal="true" aria-label={t('ux.menu')}>
        <div className="command-head mobile-nav-head">
          <Icon name="menu" size={20} />
          <span className="mobile-nav-title">{t('ux.menu')}</span>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            onClick={onClose}
            title={t('common.close')}
            aria-label={t('common.close')}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="command-body">
          {onSearch && (
            <button
              type="button"
              className="mobile-nav-search"
              aria-label={t('ux.searchPosts')}
              onClick={onSearch}
            >
              <Icon name="search" size={18} />
              <span>{t('ux.searchPlaceholder')}</span>
            </button>
          )}
          {groups.map((group) => (
            <section className="command-group" key={group.key}>
              <p className="command-label">
                <Icon name={group.icon || 'menu'} size={14} />
                {group.label}
              </p>
              <div className="command-links">
                {group.links.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={EXACT_NAV_PATHS.has(link.to)}
                    className={commandLinkClass}
                    onClick={onClose}
                  >
                    <Icon name={link.icon || 'chevronRight'} size={17} />
                    <span>{link.label}</span>
                  </NavLink>
                ))}
              </div>
            </section>
          ))}
          {!signedIn && (
            <div className="mobile-nav-auth">
              <Link className="btn ghost" to="/login" onClick={onClose}>{t('nav.login')}</Link>
              <Link className="btn" to="/register" onClick={onClose}>{t('nav.register')}</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
