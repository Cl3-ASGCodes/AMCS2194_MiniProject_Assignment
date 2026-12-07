import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';

const initialsFor = (value) => value
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0].toUpperCase())
  .join('');

export default function UserMenu({ user, logout, logoutAll }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const displayName = user?.name || user?.username || user?.email || t('roles.user');

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="shell-user" ref={menuRef}>
      <button type="button" className="shell-user-button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="shell-avatar">{initialsFor(displayName)}</span>
        <span className="shell-user-name">{displayName}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div className="shell-menu" aria-label={t('ux.account')}>
          <div className="shell-menu-head">
            <strong>{displayName}</strong>
            <span>{t('roles.user')}</span>
          </div>
          <Link to="/profile" onClick={() => setOpen(false)}>
            <Icon name="profile" size={17} />
            {t('nav.profile')}
          </Link>
          <Link to="/settings" onClick={() => setOpen(false)}>
            <Icon name="settings" size={17} />
            {t('nav.settings')}
          </Link>
          <button type="button" onClick={() => { setOpen(false); logout(); }}>
            <Icon name="logout" size={17} />
            {t('nav.logout')}
          </button>
          {logoutAll && (
            <button type="button" onClick={() => { setOpen(false); logoutAll(); }}>
              <Icon name="logout" size={17} />
              {t('nav.logoutAll')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
