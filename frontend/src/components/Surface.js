const TONES = ['default', 'raised', 'sunken'];

export default function Surface({ as: Component = 'div', tone = 'default', padded = true, className = '', children, ...rest }) {
  const safeTone = TONES.includes(tone) ? tone : 'default';
  const classes = [
    'ui-surface',
    `ui-surface--${safeTone}`,
    padded ? 'ui-surface--padded' : '',
    className,
  ].filter(Boolean).join(' ');

  return <Component className={classes} {...rest}>{children}</Component>;
}
