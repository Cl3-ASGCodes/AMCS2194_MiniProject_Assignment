import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { posts } from '../../api/modules';
import { useToast } from '../../components/Toast';

const parseTranslation = (result) => {
  if (typeof result === 'string') return { text: result, unsupported: false };
  const data = result?.data !== undefined && result?.data !== null ? result.data : result;
  if (typeof data === 'string') return { text: data, unsupported: false };
  const text = data?.translatedContent ?? data?.translatedText ?? data?.translation ?? data?.text ?? data?.content ?? '';
  const unsupported = Boolean(data?.unsupported ?? result?.unsupported ?? false);
  return { text: String(text ?? ''), unsupported };
};

export default function TranslateButton({ post, target = 'en', disabled = false, notice = null }) {
  const { t } = useTranslation();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [translation, setTranslation] = useState(null);

  const content = post?.postContent ?? post?.content ?? '';
  if (disabled || !post?.id || !content) return null;

  const translate = async () => {
    setBusy(true);
    try {
      const result = await posts.translate(post.id, { target });
      setTranslation(parseTranslation(result));
      notify(t('posts.translated'), 'success');
    } catch (err) {
      if (err?.response?.data?.error?.code === 'LANG_UNSUPPORTED') {
        setTranslation({ text: '', unsupported: true });
        notify(t('posts.translationUnsupported'), 'warning');
      } else {
        notify(`${t('posts.translateFailed')}: ${errorMessage(err)}`, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="translate-control">
      {notice && <span className="muted translate-notice">{notice}</span>}
      <button
        type="button"
        className="link"
        onClick={translate}
        disabled={busy}
        title={target === 'en' ? t('posts.translateToEnglish') : undefined}
      >
        {busy ? t('posts.translating') : t('posts.translate')}
      </button>
      {translation && (
        <div className="post-translation">
          <strong>{t('posts.translated')}</strong>{' '}
          {translation.unsupported ? t('posts.translationUnsupported') : translation.text}
        </div>
      )}
    </span>
  );
}
