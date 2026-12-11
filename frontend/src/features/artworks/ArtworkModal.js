import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';
import { artworkImageSrc, onArtworkImageError } from './artworkPlaceholder';

export default function ArtworkModal({ artwork, onClose, onSave }) {
  const { t } = useTranslation();
  const isEditing = !!artwork;

  const [form, setForm] = useState({
    title: artwork?.title || '',
    description: artwork?.description || '',
    tags: artwork?.tags || '',
    visibility: artwork?.visibility || 'public',
    mediaUrl: artwork?.mediaUrl || '',
    frameSize: artwork?.frameSize || '1920x1080',
    dateTaken: artwork?.dateTaken ? new Date(artwork.dateTaken).toISOString().slice(0, 10) : '',
  });

  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(artwork?.mediaUrl || '');
  const fileInput = useRef();

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    setErrors({});
    try {
      // 1. Get presigned URL
      const { data } = await api.post('/uploads/presign', {
        kind: 'artwork',
        contentType: file.type,
        size: file.size
      });
      const p = data.data;

      // 2. Upload to storage
      const put = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: file });
      if (!put.ok) throw new Error(`Storage returned ${put.status}`);

      // 3. Save key to form and show the local file immediately (keys are not URLs).
      setForm((prev) => ({ ...prev, mediaUrl: p.key }));
      const localObjUrl = URL.createObjectURL(file);
      setPreview(localObjUrl);

      // Auto-detect nearest size and aspect ratio
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const ratio = w / h;
        // Nearest presets: 1080x1080 (1.0), 1920x1080 (1.78), 1080x1350 (0.8), 1280x720 (1.78)
        let best = '1920x1080';
        let minDiff = 999;
        const presets = [
          { name: '1080x1080', r: 1.0 },
          { name: '1920x1080', r: 16 / 9 },
          { name: '1080x1350', r: 1080 / 1350 },
          { name: '720x1280', r: 720 / 1280 },
        ];
        presets.forEach((pObj) => {
          const diff = Math.abs(pObj.r - ratio);
          if (diff < minDiff) {
            minDiff = diff;
            best = pObj.name;
          }
        });
        setForm((prev) => ({ ...prev, frameSize: best, frameWidth: w, frameHeight: h, frameAspectRatio: ratio }));
      };
      img.src = localObjUrl;
    } catch (err) {
      setErrors({ _: errorMessage(err) });
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});

    try {
      if (isEditing) {
        // `artwork.mediaUrl` here is the serializer's signed URL, not the stored
        // key. Resubmitting it unchanged would both fail the 500-char schema
        // limit and overwrite the key with an expiring URL — omit it unless a
        // new file was uploaded in this session (which sets a fresh key).
        const payload = { ...form };
        if (payload.mediaUrl === artwork.mediaUrl) delete payload.mediaUrl;
        await api.patch(`/artworks/${artwork.id}`, payload);
      } else {
        await api.post('/artworks', form);
      }
      onSave(); // Trigger refresh in parent
    } catch (err) {
      setErrors({ ...fieldErrors(err), _: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{isEditing ? t('artwork.edit', 'Edit Artwork') : t('artwork.upload', 'Upload Artwork')}</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>

        <form onSubmit={handleSubmit}>
          {!form.mediaUrl ? (
            <div className="field" style={{ alignItems: 'flex-start' }}>
              <span>{t('artwork.file', 'Artwork File')}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleUpload}
                ref={fileInput}
                disabled={uploading}
              />
              {uploading && <small className="muted">{t('uploading', 'Uploading...')}</small>}
            </div>
          ) : (
            <div style={{ marginBottom: 16 }}>
              <span style={{ fontSize: 13, color: 'var(--mut)' }}>{t('artwork.preview', 'Preview')}</span>
              <img
                src={preview || artworkImageSrc({ mediaUrl: form.mediaUrl, id: artwork?.id, title: form.title })}
                alt={t('artwork.preview', 'Preview')}
                onError={(event) => onArtworkImageError(event, { id: artwork?.id, title: form.title })}
                style={{ width: '100%', borderRadius: 8, marginTop: 4 }}
              />
              <button type="button" className="link" onClick={() => { setForm({ ...form, mediaUrl: '' }); setPreview(''); }}>
                {t('artwork.changeFile', 'Change File')}
              </button>
            </div>
          )}

          <Field label={t('artwork.title', 'Title')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={255} error={errors.title} />
          <Field as="textarea" rows={3} label={t('artwork.description', 'Description')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          <Field label={t('artwork.tags', 'Tags (comma separated)')} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder={t('artwork.tagsPlaceholder', 'fantasy, original, anime')} error={errors.tags} />

          <Field as="select" label={t('artwork.frameSize', 'Image Frame Size')} value={form.frameSize} onChange={(e) => setForm({ ...form, frameSize: e.target.value })}>
            <option value="1920x1080">1920 x 1080 (Landscape)</option>
            <option value="1080x1080">1080 x 1080 (Square)</option>
            <option value="1080x1350">1080 x 1350 (Portrait)</option>
            <option value="720x1280">720 x 1280 (Story)</option>
          </Field>

          <Field type="date" label={t('artwork.dateTaken', 'Date Taken')} value={form.dateTaken} onChange={(e) => setForm({ ...form, dateTaken: e.target.value })} />

          <Field as="select" label={t('artwork.visibility', 'Visibility')} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} error={errors.visibility}>
            <option value="public">{t('artwork.public', 'Public')}</option>
            <option value="followers">{t('artwork.followers', 'Followers Only')}</option>
            <option value="subscribers">{t('artwork.subscribers', 'Subscribers Only')}</option>
            <option value="private">{t('artwork.private', 'Private')}</option>
          </Field>

          {errors._ && <p className="err">{errors._}</p>}

          <button type="submit" disabled={saving || uploading || !form.mediaUrl}>
            {saving ? t('saving', 'Saving...') : t('save', 'Save')}
          </button>
        </form>
      </div>
    </div>
  );
}
