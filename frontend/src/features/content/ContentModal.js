import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';
import { GENRES, genreLabel } from './genres';

const slugOf = (value) => (typeof value === 'string' ? value : value?.slug || '');
const nameOf = (value) => (typeof value === 'string' ? value : value?.name || value?.slug || '');

export default function ContentModal({ content, onClose, onSave }) {
  const { t } = useTranslation();
  const isEditing = !!content;
  
  const [form, setForm] = useState({
    title: content?.title || '',
    description: content?.description || '',
    contentType: content?.contentType || 'comic',
    status: content?.status || 'draft',
    isMature: content?.isMature || false,
    coverKey: content?.coverUrl || '', // Note: Backend serializer returns coverUrl, but expects coverKey on save
  });

  const [selectedGenres, setSelectedGenres] = useState(
    () => (content?.genres || []).map(slugOf).filter(Boolean),
  );
  const [tagsText, setTagsText] = useState(
    () => (content?.tags || []).map(nameOf).filter(Boolean).join(', '),
  );

  const toggleGenre = (slug) => setSelectedGenres((prev) => (
    prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
  ));
  
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef();

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true); setErrors({});
    try {
      const { data } = await api.post('/uploads/presign', { kind: 'cover', contentType: file.type, size: file.size });
      const p = data.data;
      const put = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: file });
      if (!put.ok) throw new Error(`Storage returned ${put.status}`);
      setForm((prev) => ({ ...prev, coverKey: p.key }));
    } catch (err) { setErrors({ _: errorMessage(err) }); } 
    finally { setUploading(false); if (fileInput.current) fileInput.current.value = ''; }
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setErrors({});
    try {
      const payload = {
        ...form,
        genres: selectedGenres,
        tags: tagsText.split(',').map((s) => s.trim()).filter(Boolean),
      };
      // On edit, form.coverKey starts as the serializer's signed coverUrl, not
      // the stored key. Resubmitting it unchanged can exceed the schema limit
      // and fails the owned-key check — omit it to keep the current cover.
      if (isEditing && payload.coverKey && payload.coverKey === content?.coverUrl) {
        delete payload.coverKey;
      } else if (!payload.coverKey) {
        payload.coverKey = null;
      }
      
      if (isEditing) await api.patch(`/contents/${content.id}`, payload);
      else await api.post('/contents', payload);
      onSave();
    } catch (err) { setErrors({ ...fieldErrors(err), _: errorMessage(err) }); } 
    finally { setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{isEditing ? t('content.edit', 'Edit Content') : t('content.create', 'Create Content')}</h2>
          <button type="button" className="close-btn" onClick={onClose}>&times;</button>
        </div>
        <form onSubmit={handleSubmit}>
          <Field label={t('content.title', 'Title')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={255} error={errors.title} />
          <Field as="textarea" rows={3} label={t('content.desc', 'Description')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          
          <div style={{ display: 'flex', gap: 16 }}>
            <Field as="select" label={t('content.typeLabel', 'Type')} value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value })} error={errors.contentType}>
              {['comic', 'manga', 'novel', 'other'].map((value) => (
                <option key={value} value={value}>{t(`content.type.${value}`, value)}</option>
              ))}
            </Field>
            <Field as="select" label={t('content.statusLabel', 'Status')} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} error={errors.status}>
              {['draft', 'published', 'hidden'].map((value) => (
                <option key={value} value={value}>{t(`content.status.${value}`, value)}</option>
              ))}
            </Field>
          </div>

          <div className="field">
            <span>{t('content.genresLabel', 'Genres')}</span>
            <div className="genre-picker">
              {GENRES.map((genre) => (
                <label key={genre.slug} className="check">
                  <input
                    type="checkbox"
                    checked={selectedGenres.includes(genre.slug)}
                    onChange={() => toggleGenre(genre.slug)}
                  />
                  {genreLabel(t, genre)}
                </label>
              ))}
            </div>
          </div>

          <Field
            label={t('content.tags', 'Tags')}
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder={t('content.tagsHint', 'Comma-separated themes, e.g. found-family, ongoing')}
            error={errors.tags}
          />

          <label className="check">
            <input type="checkbox" checked={form.isMature} onChange={(e) => setForm({ ...form, isMature: e.target.checked })} /> 
            {t('content.mature', 'Mature Content (18+)')}
          </label>

          {!form.coverKey ? (
            <div className="field" style={{ alignItems: 'flex-start' }}>
              <span>{t('content.cover', 'Cover Image')}</span>
              <input type="file" accept="image/*" onChange={handleUpload} ref={fileInput} disabled={uploading} />
              {uploading && <small className="muted">{t('uploading', 'Uploading...')}</small>}
            </div>
          ) : (
            <div style={{ marginBottom: 16 }}>
              <span style={{ fontSize: 13, color: 'var(--mut)' }}>{t('content.coverPreview', 'Cover Preview')}</span>
              <img src={form.coverKey.length > 50 ? form.coverKey : '#'} alt={t('content.coverAlt', 'Cover')} style={{ width: 100, borderRadius: 4, marginTop: 4, display: 'block' }} />
              <button type="button" className="link" onClick={() => setForm({ ...form, coverKey: '' })}>{t('changeFile', 'Change File')}</button>
            </div>
          )}

          {errors._ && <p className="err">{errors._}</p>}
          <button type="submit" disabled={saving || uploading}>{saving ? t('saving', 'Saving...') : t('save', 'Save')}</button>
        </form>
      </div>
    </div>
  );
}