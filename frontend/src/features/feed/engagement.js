import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/client';
import { engagement } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/Toast';
import { InlineAlert } from '../../components/ui';

export const POST_TARGET_TYPE = 'feed_post';

const unwrapData = (result) => (result?.data !== undefined ? result.data : result);

export function getEngagementGate(user) {
  if (!user) return { canEngage: false, promptKey: 'social.signInToEngage' };
  if (user.accountStatus !== 'active') return { canEngage: false, promptKey: 'social.verifiedToEngage' };
  return { canEngage: true, promptKey: '' };
}

export function EngagementNotice({ gate, notice }) {
  const { t } = useTranslation();
  if (!gate.canEngage) return <InlineAlert tone="info">{t(gate.promptKey)}</InlineAlert>;
  if (!notice) return null;
  const text = typeof notice === 'string' ? notice : notice.text;
  const tone = typeof notice === 'string' ? 'success' : notice.tone || 'success';
  return text ? <InlineAlert tone={tone}>{text}</InlineAlert> : null;
}

export default function useEngagementControls() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const { notify } = useToast();
  const gate = useMemo(() => getEngagementGate(user), [user]);
  const [overrides, setOverrides] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');
  const [commentPost, setCommentPost] = useState(null);

  const patch = useCallback((id, change) => {
    if (id == null) return;
    setOverrides((current) => ({ ...current, [id]: { ...(current[id] || {}), ...change } }));
  }, []);

  const adjustCount = useCallback((post, field, delta) => {
    const id = post?.id;
    if (id == null) return;
    setOverrides((current) => {
      const base = current[id]?.[field] ?? post[field] ?? 0;
      const numeric = Number(base);
      const next = (Number.isFinite(numeric) ? numeric : 0) + delta;
      return { ...current, [id]: { ...(current[id] || {}), [field]: Math.max(0, next) } };
    });
  }, []);

  const canAct = useCallback((post) => gate.canEngage && post?.id != null, [gate.canEngage]);

  const like = useCallback(async (post) => {
    if (!canAct(post)) return;
    const wasLiked = !!post.likedByMe;
    const previous = {
      likedByMe: wasLiked,
      ...(post.likeCount != null ? { likeCount: post.likeCount } : {}),
    };
    setBusyId(post.id);
    setNotice(null);
    patch(post.id, {
      likedByMe: !wasLiked,
      ...(post.likeCount != null ? { likeCount: Math.max(0, Number(post.likeCount || 0) + (wasLiked ? -1 : 1)) } : {}),
    });
    try {
      const result = wasLiked
        ? await engagement.unlike({ targetType: POST_TARGET_TYPE, targetId: post.id })
        : await engagement.like({ targetType: POST_TARGET_TYPE, targetId: post.id });
      const data = unwrapData(result) || {};
      patch(post.id, {
        likedByMe: typeof data.liked === 'boolean' ? data.liked : !wasLiked,
        ...(data.likeCount != null ? { likeCount: data.likeCount } : {}),
      });
      setNotice({ tone: 'success', text: t('social.likeUpdated') });
    } catch (err) {
      patch(post.id, previous);
      const text = errorMessage(err);
      setNotice({ tone: 'error', text });
      notify(text, 'error');
    } finally {
      setBusyId(null);
    }
  }, [adjustCount, canAct, notify, patch, t]);

  const share = useCallback(async (post, comment = '') => {
    if (!canAct(post)) return false;
    const previous = post.shareCount != null ? { shareCount: post.shareCount } : {};
    setBusyId(post.id);
    setNotice(null);
    if (post.shareCount != null) {
      patch(post.id, { shareCount: Number(post.shareCount || 0) + 1 });
    }
    try {
      const body = comment ? { comment } : {};
      await engagement.share(post.id, body);
      if (post.shareCount == null) adjustCount(post, 'shareCount', 1);
      setNotice({ tone: 'success', text: t('social.shareCreated') });
      return true;
    } catch (err) {
      if (Object.keys(previous).length) patch(post.id, previous);
      const text = errorMessage(err);
      setNotice({ tone: 'error', text });
      notify(text, 'error');
      return false;
    } finally {
      setBusyId(null);
    }
  }, [adjustCount, canAct, notify, patch, t]);

  const openComment = useCallback((post) => {
    if (!canAct(post)) return;
    setNotice(null);
    setCommentPost(post);
  }, [canAct]);

  const closeComment = useCallback(() => setCommentPost(null), []);

  const onCommentCreated = useCallback(() => {
    adjustCount(commentPost, 'commentCount', 1);
  }, [adjustCount, commentPost]);

  const onCommentDeleted = useCallback(() => {
    adjustCount(commentPost, 'commentCount', -1);
  }, [adjustCount, commentPost]);

  const controls = useCallback((post) => ({
    post: post?.id != null ? { ...post, ...(overrides[post.id] || {}) } : post,
    showEngagement: true,
    canEngage: gate.canEngage,
    engagementBusy: busyId != null && String(busyId) === String(post?.id),
    onLike: like,
    onComment: openComment,
    onShare: share,
  }), [busyId, gate.canEngage, like, openComment, overrides, share]);

  return {
    gate,
    notice,
    controls,
    busyId,
    share,
    commentPost,
    closeComment,
    onCommentCreated,
    onCommentDeleted,
  };
}
