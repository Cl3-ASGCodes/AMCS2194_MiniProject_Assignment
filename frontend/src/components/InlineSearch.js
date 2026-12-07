import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';

export function ArrowSubmit({ label, className = '', ...props }) {
  return (
    <button type="submit" className={`inline-search-apply ${className}`.trim()} aria-label={label} {...props}>
      <Icon name="arrowRight" size={16} />
    </button>
  );
}

export function ClearControl({ label, className = 'inline-search-clear', ...props }) {
  return (
    <button type="button" className={className} aria-label={label} {...props}>
      <Icon name="close" size={14} />
    </button>
  );
}

export function InlineSearchBox({ label, value, onChange, onApply, onClear, disabled = false, maxLength = 200, name = 'q' }) {
  const { t } = useTranslation();
  const id = useId();

  const submit = (event) => {
    event.preventDefault();
    if (!disabled) onApply?.();
  };

  return (
    <form className="inline-search-form" onSubmit={submit}>
      <div className="field inline-search-field">
        <div className="inline-search-control">
          <input
            id={id}
            type="search"
            name={name}
            value={value}
            placeholder={label}
            aria-label={label}
            maxLength={maxLength}
            autoComplete="off"
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
          />
          <ClearControl label={t('common.reset')} disabled={disabled || !value} onClick={onClear} />
        </div>
      </div>
      <ArrowSubmit label={t('common.apply')} disabled={disabled} />
    </form>
  );
}

export function ClearableInput({ label, error, onClear, as: Tag = 'input', value = '', ...props }) {
  const { t } = useTranslation();
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="field inline-clearable-field">
      <div className="inline-clearable-control">
        <Tag
          id={id}
          value={value}
          placeholder={label}
          aria-label={label}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          {...props}
        />
        <ClearControl
          label={t('common.reset')}
          disabled={props.disabled || !value}
          onClick={() => onClear?.()}
        />
      </div>
      {error && <small className="err wrap-anywhere" id={errorId} role="alert">{error}</small>}
    </div>
  );
}

export default InlineSearchBox;
