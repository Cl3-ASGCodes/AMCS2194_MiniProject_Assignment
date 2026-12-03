import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';

export default function ChapterModal({ contentId, chapter, contentType, nextChapterNumber, onClose, onSave }) {
  const { t } = useTranslation();
  const isEditing = !!chapter;
  
  const [form, setForm] = useState({
    chapterNumber: chapter?.chapterNumber || nextChapterNumber,
    title: chapter?.title || '',
    contentBody: chapter?.contentBody || '',
    pages: [], // Array of { key, width, height }
  });
  
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef();

  const handlePageUploads = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploading(true); setErrors({});
    try {
      const newPages = [];
      for (const file of files) {
        const { data } = await api.post('/uploads/presign', { kind: 'page', contentType: file.type, size: file.size });
        const p = data.data;
        const put = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: file });
        if (!put.ok) throw new Error(`Storage returned ${put.status}`);
        newPages.push({ key: p.key, width: 0, height: 0 }); 
      }
      setForm((prev) => ({ ...prev, pages: [...prev.pages, ...newPages] }));
    } catch (err) { setErrors({ _: errorMessage(err) }); } 
    finally { setUploading(false); if (fileInput.current) fileInput.current.value = ''; }
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setErrors({});
    try {
      const payload = {
        chapterNumber: Number(form.chapterNumber),
        title: form.title || null,
      };

      if (contentType === 'novel') {
        payload.contentBody = form.contentBody;
      } else {
        payload.pages = form.pages;
      }

      if (isEditing) await api.patch(`/contents/${contentId}/chapters/${chapter.chapterNumber}`, payload);
      else await api.post(`/contents/${contentId}/chapters`, payload);
      onSave();
    } catch (err) { setErrors({ ...fieldErrors(err), _: errorMessage(err) }); } 
    finally { setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 700 }}>
        <div className="modal-header">
          <h2>{isEditing ? t('chapter.edit', 'Edit Chapter') : t('chapter.add', 'Add Chapter')}</h2>
          <button type="button" className="close-btn" onClick={onClose}>&times;</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', gap: 16 }}>
            <div style={{ width: 100 }}>
              <Field label={t('chapter.num', 'Ch. #')} type="number" min="1" value={form.chapterNumber} onChange={(e) => setForm({ ...form, chapterNumber: e.target.value })} required error={errors.chapterNumber} />
            </div>
            <div style={{ flex: 1 }}>
              <Field label={t('chapter.title', 'Chapter Title (Optional)')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} />
            </div>
          </div>

          {contentType === 'novel' ? (
            <Field as="textarea" rows={15} label={t('chapter.body', 'Chapter Content')} value={form.contentBody} onChange={(e) => setForm({ ...form, contentBody: e.target.value })} error={errors.contentBody} required />
          ) : (
            <div className="field" style={{ alignItems: 'flex-start' }}>
              <span>{t('chapter.pages', 'Comic Pages (Images)')}</span>
              <input type="file" accept="image/*" multiple onChange={handlePageUploads} ref={fileInput} disabled={uploading} />
              {uploading && <small className="muted">{t('uploading', 'Uploading...')}</small>}
              
              {form.pages.length > 0 && (
                <ul style={{ marginTop: 12, fontSize: 13, color: 'var(--mut)' }}>
                  {form.pages.map((p, i) => <li key={p.key}>Page {i + 1} (Uploaded)</li>)}
                </ul>
              )}
            </div>
          )}

          {errors._ && <p className="err">{errors._}</p>}
          <button type="submit" disabled={saving || uploading}>{saving ? t('saving', 'Saving...') : t('save', 'Save')}</button>
        </form>
      </div>
    </div>
  );
}