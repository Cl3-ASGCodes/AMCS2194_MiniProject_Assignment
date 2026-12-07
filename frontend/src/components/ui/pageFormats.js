import { InlineAlert, LimitedText } from './primitives';

export function FilterPagedGrid({ header, rail, filters, state, pagination, className = '', mainClassName = '', filtersClassName = '', children }) {
  return (
    <>
      {header}
      <div className={`browse-layout ui-browse-layout ${className}`.trim()}>
        {rail && <div className="browse-rail">{rail}</div>}
        <div className={`browse-main ${mainClassName}`.trim()}>
          {filters && <section className={`card browse-filters ${filtersClassName}`.trim()}>{filters}</section>}
          {state}
          {pagination}
          {children}
        </div>
      </div>
    </>
  );
}

export function FilterPagedTable({ header, rail, filters, form, state, pagination, className = '', mainClassName = '', filtersClassName = '', children }) {
  return (
    <>
      {header}
      <div className={`managed-layout ui-managed-layout ${className}`.trim()}>
        {rail && <div className="browse-rail">{rail}</div>}
        <div className={`managed-main ${mainClassName}`.trim()}>
          {filters && <section className={`card browse-filters ${filtersClassName}`.trim()}>{filters}</section>}
          {form}
          {state}
          {pagination}
          {children}
        </div>
      </div>
    </>
  );
}

export function PagedCollection({ header, state, pagination, className = '', children }) {
  return (
    <>
      {header}
      <div className={`collection-layout ui-collection-layout ${className}`.trim()}>
        {state}
        {pagination}
        {children}
      </div>
    </>
  );
}

export function EntityForm({ title, description, error, actions, busy = false, className = '', children, ...props }) {
  return (
    <form {...props} aria-busy={props['aria-busy'] ?? busy} className={`card entity-form ui-entity-form ${className}`.trim()}>
      {(title || description) && (
        <div className="shelf-head ui-shelf-head">
          <div>
            {title && <LimitedText as="h2">{title}</LimitedText>}
            {description && <p className="muted wrap-anywhere">{description}</p>}
          </div>
        </div>
      )}
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      <div className="form-grid">{children}</div>
      {actions && <div className="form-actions">{actions}</div>}
    </form>
  );
}

export function DashboardShell({ header, controls, alerts, kpis, sections, className = '' }) {
  return (
    <>
      {header}
      {controls && <div className="dashboard-controls">{controls}</div>}
      {alerts && <div className="dashboard-inline-alerts">{alerts}</div>}
      {kpis && <div className="dashboard-kpis">{kpis}</div>}
      <div className={`dashboard-grid ${className}`.trim()}>{sections}</div>
    </>
  );
}

export function StatusLine({ children, className = '' }) {
  return <div className={`status-line ${className}`.trim()}>{children}</div>;
}

export function SettingsCard({ title, description, className = '', as: Tag = 'form', children, ...props }) {
  return (
    <Tag {...props} className={`card settings-card ui-settings-card ${className}`.trim()}>
      <div className="shelf-head ui-shelf-head">
        <div>
          {title && <LimitedText as="h2">{title}</LimitedText>}
          {description && <p className="muted wrap-anywhere">{description}</p>}
        </div>
      </div>
      {children}
    </Tag>
  );
}
