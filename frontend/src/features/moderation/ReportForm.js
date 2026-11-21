import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { moderation } from '../../api/modules';
import Field from '../../components/Field';
import { InlineAlert } from '../../components/ui';

const CATEGORIES = ['inappropriate', 'cyberbullying', 'copyright', 'other'];

export default function ReportForm({ targetType, targetId, onDone }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('inappropriate');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError(t('moderation.reportTooShort'));
      return;
    }
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await moderation.createReport({ targetType, targetId: Number(targetId), category, reason: trimmed });
      setMsg(t('moderation.reportCreated'));
      setReason('');
      setOpen(false);
      if (onDone) onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <>
        <button type="button" className="link" onClick={() => { setError(''); setMsg(''); setOpen(true); }}>{t('moderation.report')}</button>
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
      </>
    );
  }

  return (
    <div className="report-form">
      <form onSubmit={submit}>
        <Field as="select" label={t('moderation.reportCategory')} value={category} onChange={(event) => setCategory(event.target.value)}>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>{t(`moderation.categoryLabel.${value}`)}</option>
          ))}
        </Field>
        <Field as="textarea" rows={3} label={t('moderation.reportReason')} value={reason} maxLength={2000} onChange={(event) => setReason(event.target.value)} required />
        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        <div className="actions">
          <button type="submit" disabled={busy}>{busy ? t('common.saving') : t('moderation.reportSubmit')}</button>
          <button type="button" className="ghost" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>{t('common.cancel')}</button>
        </div>
      </form>
    </div>
  );
}
