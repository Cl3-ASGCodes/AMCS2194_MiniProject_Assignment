export default function Field({ label, error, as: Tag = 'input', ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      <Tag {...props} />
      {error && <small className="err">{error}</small>}
    </label>
  );
}
