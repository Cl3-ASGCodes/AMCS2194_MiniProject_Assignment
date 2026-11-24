import Icon from './Icon';

export default function IconButton({ icon, label, size = 20, className = '', type = 'button', title, ...rest }) {
  const classes = ['icon-button', className].filter(Boolean).join(' ');

  return (
    <button {...rest} type={type} className={classes} aria-label={label} title={title || label}>
      <Icon name={icon} size={size} />
    </button>
  );
}
