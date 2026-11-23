export default function Skeleton({ count = 1, className = '', ...props }) {
  const numeric = Number(count);
  const rows = Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 1;
  return Array.from({ length: rows }, (_, index) => (
    <span
      {...props}
      key={index}
      className={`skeleton ${className}`.trim()}
      aria-hidden="true"
    />
  ));
}
