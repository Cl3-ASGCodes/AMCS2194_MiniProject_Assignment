import { useId } from 'react';

export default function Field({ label, error, help, as: Tag = 'input', children, ...props }) {
  const generatedId = useId();
  const id = props.id || generatedId;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help ? helpId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Tag
        {...props}
        id={id}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
      >
        {children}
      </Tag>
      {help && <small className="muted wrap-anywhere" id={helpId}>{help}</small>}
      {error && <small className="err wrap-anywhere" id={errorId} role="alert">{error}</small>}
    </div>
  );
}
