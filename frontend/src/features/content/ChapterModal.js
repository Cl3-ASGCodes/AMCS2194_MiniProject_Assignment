import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api, { errorMessage, fieldErrors } from '../../api/client';
import Field from '../../components/Field';

const MAX_PDF_BYTES = 100 * 1024 * 1024;
const isPdfFile = (file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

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
  const [processingPdf, setProcessingPdf] = useState(false);
  const [source, setSource] = useState(() => {
    if (chapter?.pages?.length) return 'pages';
    return contentType === 'novel' ? 'text' : 'pages';
  });
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfKey, setPdfKey] = useState('');
  const fileInput = useRef();
  const pdfInput = useRef();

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

  const handlePdfUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const resetInput = () => { if (pdfInput.current) pdfInput.current.value = ''; };
    if (!isPdfFile(file)) {
      setErrors({ _: t('chapter.pdfInvalid', 'Please choose a PDF file.') });
      resetInput();
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setErrors({ _: t('chapter.pdfTooLarge', 'PDF must be 100 MB or smaller.') });
      resetInput();
      return;
    }

    setUploading(true); setErrors({});
    try {
      const { data } = await api.post('/uploads/presign', { kind: 'pdf', contentType: 'application/pdf', size: file.size });
      const p = data.data;
      const put = await fetch(p.uploadUrl, { method: p.method, headers: p.headers, body: file });
      if (!put.ok) throw new Error(`Storage returned ${put.status}`);
      setPdfFile(file);
      setPdfKey(p.key);
    } catch (err) { setErrors({ _: errorMessage(err) }); }
    finally { setUploading(false); resetInput(); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true); setErrors({});
    try {
      const payload = {
        chapterNumber: Number(form.chapterNumber),
        title: form.title || null,
      };

      if (source === 'pdf') {
        if (!pdfKey) throw new Error(t('chapter.pdfRequired', 'Choose a PDF file first'));
        payload.pdfKey = pdfKey;
        setProcessingPdf(true);
      } else if (source === 'text') {
        payload.contentBody = form.contentBody;
      } else if (!isEditing || form.pages.length > 0) {
        // On edit, an empty page list means "keep the existing pages".
        payload.pages = form.pages;
      }

      if (isEditing) await api.patch(`/contents/${contentId}/chapters/${chapter.chapterNumber}`, payload);
      else await api.post(`/contents/${contentId}/chapters`, payload);
      onSave();
    } catch (err) { setErrors({ ...fieldErrors(err), _: errorMessage(err) }); }
    finally { setSaving(false); setProcessingPdf(false); }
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

          <div className="field">
            <span>{t('chapter.source', 'Chapter format')}</span>
            <div className="chapter-source-options" role="radiogroup" aria-label={t('chapter.source', 'Chapter format')}>
              {contentType === 'novel' && (
                <label className="check">
                  <input type="radio" name="chapter-source" checked={source === 'text'} onChange={() => setSource('text')} />
                  {t('chapter.text', 'Text')}
                </label>
              )}
              <label className="check">
                <input type="radio" name="chapter-source" checked={source === 'pages'} onChange={() => setSource('pages')} />
                {contentType === 'novel'
                  ? t('chapter.pageImages', 'Page images')
                  : t('chapter.pages', 'Comic Pages (Images)')}
              </label>
              <label className="check">
                <input type="radio" name="chapter-source" checked={source === 'pdf'} onChange={() => setSource('pdf')} />
                {t('chapter.pdf', 'PDF (converted to images)')}
              </label>
            </div>
          </div>

          {source === 'pdf' ? (
            <div className="field" style={{ alignItems: 'flex-start' }}>
              <span>{t('chapter.pdfLabel', 'Chapter PDF')}</span>
              <input type="file" accept="application/pdf,.pdf" onChange={handlePdfUpload} ref={pdfInput} disabled={uploading} />
              {uploading && <small className="muted">{t('uploading', 'Uploading...')}</small>}
              {pdfFile && !uploading && (
                <small className="muted">{pdfFile.name}</small>
              )}
              <small className="muted">
                {t('chapter.pdfHelp', 'The full PDF is converted into page images when you save. Up to 100 MB.')}
              </small>
            </div>
          ) : source === 'text' ? (
            <Field as="textarea" rows={15} label={t('chapter.body', 'Chapter Content')} value={form.contentBody} onChange={(e) => setForm({ ...form, contentBody: e.target.value })} error={errors.contentBody} required />
          ) : (
            <div className="field" style={{ alignItems: 'flex-start' }}>
              <span>{t('chapter.pages', 'Comic Pages (Images)')}</span>
              <input type="file" accept="image/*" multiple onChange={handlePageUploads} ref={fileInput} disabled={uploading} />
              {uploading && <small className="muted">{t('uploading', 'Uploading...')}</small>}

              {isEditing && chapter?.pages?.length > 0 && form.pages.length === 0 && (
                <small className="muted">
                  {t('chapter.existingPages', 'Existing pages are kept unless you upload replacements.')}
                </small>
              )}
              {form.pages.length > 0 && (
                <ul style={{ marginTop: 12, fontSize: 13, color: 'var(--mut)' }}>
                  {form.pages.map((p, i) => <li key={p.key}>{t('chapter.page', 'Page')} {i + 1} ({t('chapter.uploaded', 'Uploaded')})</li>)}
                </ul>
              )}
            </div>
          )}

          {processingPdf && <p className="muted">{t('chapter.pdfConverting', 'Converting PDF pages…')}</p>}

          {errors._ && <p className="err">{errors._}</p>}
          <button type="submit" disabled={saving || uploading}>{saving ? t('saving', 'Saving...') : t('save', 'Save')}</button>
        </form>
      </div>
    </div>
  );
}