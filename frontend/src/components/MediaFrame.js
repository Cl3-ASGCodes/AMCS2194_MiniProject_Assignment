import { useEffect, useState } from 'react';
import Icon from './Icon';

const RATIOS = ['wide', 'hero', 'feed', 'square', 'poster'];

export default function MediaFrame({
  src,
  alt = '',
  ratio = 'wide',
  label = '',
  icon = 'image',
  fallbackSrc = '',
  className = '',
  imageClassName = '',
  loading = 'lazy',
  onError,
  children,
  ...rest
}) {
  const [failed, setFailed] = useState(false);
  const frameRatio = RATIOS.includes(ratio) ? ratio : 'wide';
  const showFallback = !src || failed;
  const classes = ['media-frame', `media-frame--${frameRatio}`, className].filter(Boolean).join(' ');

  useEffect(() => {
    setFailed(false);
  }, [src]);

  function handleError(event) {
    setFailed(true);

    if (onError) {
      onError(event);
    }
  }

  return (
    <div className={classes} {...rest}>
      {showFallback && fallbackSrc ? (
        <img className={imageClassName} src={fallbackSrc} alt={alt} loading={loading} decoding="async" />
      ) : showFallback ? (
        <span
          className="media-frame__fallback"
          role={label ? 'img' : undefined}
          aria-label={label || undefined}
          aria-hidden={label ? undefined : true}
        >
          <Icon name={icon} size={28} />
          {label ? <span className="media-frame__label">{label}</span> : null}
        </span>
      ) : (
        <img className={imageClassName} src={src} alt={alt} loading={loading} decoding="async" onError={handleError} />
      )}
      {children}
    </div>
  );
}
