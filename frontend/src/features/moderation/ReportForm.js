import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { cleanTag } from '../../utils/userTag';
import { reports } from '../../api/modules';
import Field from '../../components/Field';
import { FormPartial, FormNotice, InlineAlert, StatusDialog } from '../../components/ui';

const CATEGORIES = ['inappropriate', 'cyberbullying', 'copyright', 'scam', 'other'];

export default function ReportForm({ targetType, targetId, reportedUser, reportedUserId, onDone, variant, mode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('inappropriate');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [msg, setMsg] = useState('');
  const resolvedMode = mode || (variant === 'modal' ? 'popup' : variant === 'inline' ? 'panel' : 'invoker');

  const submit = async (event) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setReasonError(t('moderation.reportTooShort'));
      return;
    }
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const tag = cleanTag(String(reportedUser ?? (typeof reportedUserId === 'string' && !/^\d+$/.test(reportedUserId) ? reportedUserId : '') ?? ''));
      await reports.create({
        targetType,
        targetId: targetType === 'user' ? cleanTag(String(targetId)) || targetId : Number(targetId),
        category,
        reason: trimmed,
        ...(tag ? { reportedUser: tag } : {}),
      });
      setMsg(t('moderation.reportCreated'));
      setReason('');
      if (resolvedMode === 'popup') setOpen(false);
      if (onDone) onDone();
    } catch (err) {
      const errs = fieldErrors(err);
      if (errs.reason) setReasonError(errs.reason);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setOpen(false);
    setError('');
  };

  const form = (
    <form onSubmit={submit}>
      <Field as="select" label={t('moderation.reportCategory')} value={category} onChange={(event) => setCategory(event.target.value)}>
        {CATEGORIES.map((value) => (
          <option key={value} value={value}>{t(`moderation.categoryLabel.${value}`)}</option>
        ))}
      </Field>
      <Field as="textarea" rows={3} label={t('moderation.reportReason')} value={reason} maxLength={2000} error={reasonError} onChange={(event) => { setReason(event.target.value); setReasonError(''); }} required />
      <FormNotice error={error} />
      <div className="actions">
        <button type="submit" disabled={busy}>{busy ? t('common.saving') : t('moderation.reportSubmit')}</button>
        <button type="button" className="ghost" disabled={busy} onClick={reset}>{t('common.cancel')}</button>
      </div>
    </form>
  );

  return (
    <>
      <FormPartial
        mode={resolvedMode}
        open={open}
        onOpenChange={setOpen}
        title={t('moderation.report')}
        invokerLabel={t('moderation.report')}
        closeLabel={t('common.close')}
        size="wide"
        busy={busy}
      >
        <div className="report-form">
          {form}
          {resolvedMode !== 'popup' && msg && <InlineAlert tone="success">{msg}</InlineAlert>}
        </div>
      </FormPartial>
      {resolvedMode === 'popup' && (
        <StatusDialog open={Boolean(msg)} onClose={() => setMsg('')} title={t('moderation.report')} message={msg} tone="success" />
      )}
    </>
  );
}
