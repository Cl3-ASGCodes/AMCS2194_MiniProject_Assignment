export default function ConfirmButton({ onClick, message, className = 'danger-btn', children, ...props }) {
  return (
    <button
      type="button"
      className={className}
      {...props}
      onClick={(event) => {
        if (window.confirm(message)) onClick(event);
      }}
    >
      {children}
    </button>
  );
}
