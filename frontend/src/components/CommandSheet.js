import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';
import { EXACT_NAV_PATHS } from '../config/navigation';

const commandLinkClass = ({ isActive }) => (isActive ? 'command-link active' : 'command-link');

export default function CommandSheet({ open, onClose, groups, query: initialQuery, onQueryChange, onSearch }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery(initialQuery);
    inputRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, initialQuery, onClose]);

  if (!open) {
    return null;
  }

  const normalized = query.trim().toLowerCase();
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      links: group.links.filter((link) => link.label.toLowerCase().includes(normalized)),
    }))
    .filter((group) => group.links.length > 0);

  function updateQuery(event) {
    setQuery(event.target.value);
    onQueryChange(event.target.value);
  }

  function submit(event) {
    event.preventDefault();
    onSearch(query);
  }

  return (
    <div
      className="command-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="command-sheet" role="dialog" aria-modal="true" aria-label={t('ux.primaryNav')}>
        <form className="command-head" onSubmit={submit}>
          <Icon name="search" size={20} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={updateQuery}
            aria-label={t('ux.searchPlaceholder')}
            placeholder={t('ux.searchPlaceholder')}
          />
          <button type="button" className="icon-button" onClick={onClose} title={t('common.close')}>
            <Icon name="close" size={18} />
          </button>
        </form>
        <div className="command-body">
          {visibleGroups.length === 0 ? (
            <p className="command-empty">{t('common.empty')}</p>
          ) : (
            visibleGroups.map((group) => (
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
            ))
          )}
        </div>
      </div>
    </div>
  );
}
