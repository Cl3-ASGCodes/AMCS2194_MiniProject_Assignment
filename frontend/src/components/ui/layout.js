import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../Icon';
import { InlineAlert, LimitedText, Money, StatusBadge } from './primitives';

export function FeeBreakdown({ charge, compact = false }) {
  const { t } = useTranslation();
  if (!charge) return null;
  return (
    <div className={`fee-breakdown ui-fee-breakdown ${compact ? 'compact' : ''}`.trim()}>
      {!compact && <h3>{t('ux.paymentBreakdown')}</h3>}
      <div className="payment-summary">
        <div className="summary-row"><span>{t('ux.baseMYR')}</span><strong><Money value={charge.amountBaseMYR} currency="MYR" /></strong></div>
        <div className="summary-row"><span>{t('ux.platformFee')}</span><strong><Money value={charge.platformFeeMYR} currency="MYR" /></strong></div>
        {charge.route && <div className="summary-row"><span>{t('ux.paymentRoute')}</span><strong className="route-pill" title={charge.route}>{charge.route}</strong></div>}
        <div className="summary-row"><span>{t('checkout.amountCharged')}</span><strong><Money value={charge.amountCharged} currency={charge.currency || 'MYR'} /></strong></div>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="page-header ui-page-header">
      <div>
        {eyebrow && <p className="eyebrow wrap-anywhere"><Icon name="sparkles" size={13} />{eyebrow}</p>}
        <LimitedText as="h1">{title}</LimitedText>
        {description && <p className="muted page-description wrap-anywhere">{description}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}

export function SectionPanel({ title, description, actions, children, className = '', id }) {
  return (
    <section id={id} className={`card section-panel ui-section-panel ${className}`.trim()}>
      <div className="shelf-head ui-shelf-head">
        <div>
          {title && <LimitedText as="h2">{title}</LimitedText>}
          {description && <p className="muted wrap-anywhere">{description}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Hero({ eyebrow, title, description, actions, children }) {
  return (
    <section className="hero ui-hero">
      {eyebrow && <p className="eyebrow wrap-anywhere">{eyebrow}</p>}
      <LimitedText as="h1">{title}</LimitedText>
      {description && <p className="wrap-anywhere">{description}</p>}
      {(actions || children) && <div className="hero-actions">{actions}{children}</div>}
    </section>
  );
}

export function ChipFilter({ options, value, onChange, label }) {
  return (
    <div className="chip-row ui-chip-row" role="group" aria-label={label}>
      {options.map((option) => {
        const optionValue = typeof option === 'string' ? option : option.value;
        const optionLabel = typeof option === 'string' ? option : option.label;
        return (
          <button
            key={optionValue}
            type="button"
            className={value === optionValue ? 'chip active' : 'chip'}
            aria-pressed={value === optionValue}
            onClick={() => onChange(optionValue)}
          >
            <LimitedText>{optionLabel}</LimitedText>
          </button>
        );
      })}
    </div>
  );
}

export function FilterLink({ to, active = false, children, ...props }) {
  return (
    <Link className={active ? 'chip active' : 'chip'} aria-current={active ? 'page' : undefined} to={to} {...props}>
      <LimitedText>{children}</LimitedText>
    </Link>
  );
}

export function FilterRail({ title, description, label, groups = [], children, className = '' }) {
  return (
    <aside className={`card section-panel ui-section-panel filter-rail ${className}`.trim()} aria-label={label || title}>
      <div className="shelf-head ui-shelf-head">
        <div>
          {title && <LimitedText as="h2">{title}</LimitedText>}
          {description && <p className="muted wrap-anywhere">{description}</p>}
        </div>
      </div>
      {groups.map((group, index) => (
        <div className="filter-rail-group" key={group.label || group.key || index}>
          {group.label && <h3>{group.label}</h3>}
          {group.node || (
            <div className="chip-row ui-chip-row" role={group.label ? 'group' : undefined} aria-label={group.label}>
              {group.items.map((item) => (
                <FilterLink
                  key={item.key ?? item.to}
                  to={item.to}
                  active={item.active}
                  title={item.title}
                  aria-label={item.ariaLabel}
                >
                  {item.label}
                </FilterLink>
              ))}
            </div>
          )}
        </div>
      ))}
      {children}
    </aside>
  );
}

export function Shelf({ title, description, actions, children }) {
  return (
    <section className="shelf ui-shelf">
      <div className="shelf-head ui-shelf-head">
        <div>
          {title && <LimitedText as="h2">{title}</LimitedText>}
          {description && <p className="muted wrap-anywhere">{description}</p>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Tabs({ tabs, value, onChange, label }) {
  const selectedIndex = tabs.findIndex((tab) => tab.value === value);
  const handleKeyDown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const lastIndex = tabs.length - 1;
    let nextIndex = selectedIndex;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = lastIndex;
    else if (event.key === 'ArrowRight') nextIndex = selectedIndex >= lastIndex ? 0 : selectedIndex + 1;
    else nextIndex = selectedIndex <= 0 ? lastIndex : selectedIndex - 1;
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    onChange(nextTab.value);
    event.currentTarget.querySelectorAll('[role="tab"]')[nextIndex]?.focus();
  };

  return (
    <div className="tabs ui-tabs" role="tablist" aria-label={label} onKeyDown={handleKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          tabIndex={value === tab.value ? 0 : -1}
          className={value === tab.value ? 'tab active' : 'tab'}
          onClick={() => onChange(tab.value)}
        >
          <LimitedText>{tab.label}</LimitedText>
        </button>
      ))}
    </div>
  );
}

export function ScrollableRegion({ children, className = '', maxHeight, ariaLabel }) {
  return (
    <div
      className={`ui-scroll-region ${className}`.trim()}
      style={maxHeight ? { maxHeight } : undefined}
      role="region"
      aria-label={ariaLabel}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export function DataTable({ columns = [], rows = [], rowKey, ariaLabel, className = '', scrollable = false, maxHeight, scrollLabel }) {
  const keyFor = (row, index) => {
    if (typeof rowKey === 'function') return rowKey(row, index);
    if (rowKey && row?.[rowKey] !== undefined) return row[rowKey];
    return row?.id ?? index;
  };
  return (
    <div
      className={`table-wrap data-table-wrap ui-table-wrap ${scrollable ? 'ui-scroll-region' : ''} ${className}`.trim()}
      style={scrollable && maxHeight ? { maxHeight } : undefined}
      role={scrollable ? 'region' : undefined}
      aria-label={scrollable ? (scrollLabel || ariaLabel) : undefined}
      tabIndex={scrollable ? 0 : undefined}
    >
      <table className="data-table ui-table responsive-table" aria-label={ariaLabel}>
        <thead>
          <tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={keyFor(row, index)}>
              {columns.map((column) => (
                <td key={column.key} className={column.className || undefined} data-label={typeof column.label === 'string' ? column.label : undefined}>
                  {typeof column.render === 'function' ? column.render(row, index) : row?.[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReceiptCard({ title, rows = [], tone = 'success', status, charge, footer }) {
  const badgeLabel = status !== undefined ? status : rows[0]?.value;
  const shownRows = status !== undefined ? rows : rows.slice(1);
  return (
    <section className={`card receipt-card ui-receipt-card ${tone}`}>
      <div className="receipt-head">
        <LimitedText as="h2">{title}</LimitedText>
        <StatusBadge tone={tone}>{badgeLabel}</StatusBadge>
      </div>
      {charge && <FeeBreakdown charge={charge} compact />}
      <dl className="receipt-grid">
        {shownRows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {footer && <div className="receipt-footer wrap-anywhere">{footer}</div>}
    </section>
  );
}

export function StatePage({ eyebrow, title, description, actionLabel, actionTo = '/', children }) {
  return (
    <section className="card narrow state-page ui-state-page">
      <div className="state-mark" aria-hidden="true"><Icon name="compass" size={28} /></div>
      {eyebrow && <p className="eyebrow wrap-anywhere">{eyebrow}</p>}
      <LimitedText as="h1">{title}</LimitedText>
      <p className="muted wrap-anywhere">{description}</p>
      {children}
      {actionLabel && <Link className="btn block" to={actionTo}>{actionLabel}</Link>}
    </section>
  );
}
