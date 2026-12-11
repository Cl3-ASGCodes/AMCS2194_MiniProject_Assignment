import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { posts } from '../../api/modules';
import Field from '../../components/Field';
import { useToast } from '../../components/Toast';
import { InlineAlert, translatedLabel } from '../../components/ui';
import { uploadFile } from './postUpload';

const EMPTY_FORM = { postContent: '', mediaUrl: '', contentId: '', artworkId: '', requiredTierId: '' };
const MAX_LENGTH = 500;
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/gif';

export default function PostComposer({ onCreated, compact = false, disabled = false }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const fileInput = useRef(null);
  const formRef = useRef(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL?.(preview);
  }, [preview]);

  useEffect(() => {
    if (open) formRef.current?.querySelector('textarea')?.focus();
  }, [open]);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const expand = () => {
    if (disabled) return;
    setErrors({});
    setFormError('');
    setOpen(true);
  };

  const handleBlur = (event) => {
    if (busy || disabled || !open) return;
    if (event.target === fileInput.current) return;
    const next = event.relatedTarget;
    if (next) {
      if (!formRef.current?.contains(next)) setOpen(false);
      return;
    }
    window.setTimeout(() => {
      if (!formRef.current?.contains(document.activeElement)) setOpen(false);
    }, 0);
  };

  const clearFile = () => {
    if (preview) URL.revokeObjectURL?.(preview);
    setFile(null);
    setPreview('');
    if (fileInput.current) fileInput.current.value = '';
  };

  const changeFile = (event) => {
    const selected = event.target.files?.[0] || null;
    if (preview) URL.revokeObjectURL?.(preview);
    setFile(selected);
    setPreview(selected && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(selected) : '');
    setErrors((current) => ({ ...current, file: '' }));
  };

  const count = form.postContent.length;
  const countLabel = t('posts.characterCount', { count, max: MAX_LENGTH, current: count, total: MAX_LENGTH });

  const submit = async (event) => {
    event.preventDefault();
    if (disabled || busy) return;
    const content = form.postContent.trim();
    const nextErrors = {};
    if (!content) nextErrors.postContent = t('common.required');
    if (form.postContent.length > MAX_LENGTH) nextErrors.postContent = translatedLabel(t, 'posts.maxLength', `Maximum ${MAX_LENGTH} characters`);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setBusy(true);
    try {
      const payload = {
        postContent: content,
        ...(form.contentId ? { contentId: Number(form.contentId) } : {}),
        ...(form.artworkId ? { artworkId: Number(form.artworkId) } : {}),
        ...(form.requiredTierId ? { requiredTierId: Number(form.requiredTierId) } : {}),
      };
      if (file) payload.mediaKey = await uploadFile(file);
      else payload.mediaUrl = form.mediaUrl.trim() || undefined;
      const created = await posts.create(payload);
      setForm(EMPTY_FORM);
      clearFile();
      notify(t('posts.created'), 'success');
      if (onCreated) onCreated(created);
      setOpen(false);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
      notify(t('posts.createFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className="card composer-launch" onClick={expand} disabled={disabled} aria-expanded="false">
        {t('posts.composerTitle')}
      </button>
    );
  }

  return (
    <form ref={formRef} id="post-composer-form" className="card composer-card" onSubmit={submit} onBlur={handleBlur} aria-label={t('posts.composerTitle')}>
      <Field
        as="textarea"
        rows={4}
        label={t('posts.postContent')}
        value={form.postContent}
        maxLength={MAX_LENGTH}
        onChange={update('postContent')}
        error={errors.postContent}
        disabled={disabled || busy}
        required
      />
      <small className="muted character-count" aria-live="polite" aria-label={countLabel}>
        {`${count}/${MAX_LENGTH}`}
      </small>
      <Field
        label={t('posts.mediaUrl')}
        value={form.mediaUrl}
        maxLength={2048}
        onChange={update('mediaUrl')}
        error={errors.mediaUrl}
        disabled={disabled || busy}
      />
      <div className="field">
        <label htmlFor="composer-image">{t('posts.attachImage')}</label>
        <input
          id="composer-image"
          ref={fileInput}
          type="file"
          accept={IMAGE_TYPES}
          onChange={changeFile}
          disabled={disabled || busy}
          aria-invalid={errors.file ? 'true' : undefined}
          aria-describedby={errors.file ? 'composer-image-error' : undefined}
        />
        {errors.file && <small className="err wrap-anywhere" id="composer-image-error" role="alert">{errors.file}</small>}
      </div>
      {preview && (
        <div className="image-preview">
          <span className="muted">{t('posts.imagePreview')}</span>
          <img src={preview} alt={t('posts.imagePreview')} />
          <button type="button" className="link" onClick={clearFile} disabled={disabled || busy}>
            {t('posts.removeImage')}
          </button>
        </div>
      )}
      {!compact && (
        <details>
          <summary>{t('posts.advanced')}</summary>
          <Field label={t('posts.contentId')} type="number" value={form.contentId} onChange={update('contentId')} error={errors.contentId} disabled={disabled || busy} />
          <Field label={t('posts.artworkId')} type="number" value={form.artworkId} onChange={update('artworkId')} error={errors.artworkId} disabled={disabled || busy} />
          <Field label={translatedLabel(t, 'posts.requiredTierId', 'Required tier ID')} type="number" value={form.requiredTierId} onChange={update('requiredTierId')} error={errors.requiredTierId} disabled={disabled || busy} />
        </details>
      )}
      {formError && <InlineAlert tone="error">{formError}</InlineAlert>}
      <button type="submit" disabled={disabled || busy}>{busy ? t('common.saving') : t('posts.create')}</button>
    </form>
  );
}
