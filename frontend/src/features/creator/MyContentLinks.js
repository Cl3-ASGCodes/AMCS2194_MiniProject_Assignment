import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Shelf } from '../../components/ui';

export const MY_CONTENT_TYPES = [
  { value: 'myGallery', countKey: 'gallery', labelKey: 'social.myGallery', fallback: 'My Gallery', to: '/artworks?mine=1' },
  { value: 'myLibrary', countKey: 'library', labelKey: 'social.myContents', fallback: 'My contents', to: '/library?tab=manage' },
  { value: 'myTiers', countKey: 'tiers', labelKey: 'social.myTiers', fallback: 'My Tiers', to: '/tiers?creatorId=self&manage=1' },
  { value: 'myItems', countKey: 'items', labelKey: 'social.myItems', fallback: 'My Items', to: '/items?creatorId=self&manage=1' },
  { value: 'myPosts', countKey: 'posts', labelKey: 'social.myPosts', fallback: 'My Posts', to: '/posts?authorId=self' },
  { value: 'myThreads', countKey: 'threads', labelKey: 'social.myThreads', fallback: 'My Threads', to: '/forum/threads?creatorId=self' },
  { value: 'myForums', countKey: 'forums', labelKey: 'social.myForums', fallback: 'My Forums', to: '/forum?mine=1' },
];

const EMPTY_COUNTS = { gallery: 0, library: 0, tiers: 0, items: 0, posts: 0, threads: 0, forums: 0 };

const totalOf = (payload, keys) => {
  if (!payload) return 0;
  if (Number.isFinite(Number(payload.meta?.total))) return Number(payload.meta.total);
  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key].length;
  }
  return 0;
};

const probeTotal = async (path, params, keys) => {
  try {
    const res = await api.get(path, { params });
    return totalOf(res.data, keys);
  } catch {
    return 0;
  }
};

export function useMyContentCounts(userId, enabled = true) {
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [loaded, setLoaded] = useState(false);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !userId) {
      setCounts(EMPTY_COUNTS);
      setLoaded(false);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const [gallery, library, tiers, items, posts, threads, forums] = await Promise.all([
        probeTotal('/artworks', { creatorId: userId, limit: 1, page: 1 }, ['rows', 'data']),
        probeTotal('/contents', { creatorId: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/tiers', { creator_id: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/items', { creator_id: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/posts', { authorId: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/forum/threads', { creatorId: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/forum/categories', { mine: 1, limit: 1, page: 1 }, ['data', 'rows']),
      ]);
      if (cancelled) return;
      setCounts({ gallery, library, tiers, items, posts, threads, forums });
      setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, [userId, enabled, nonce]);

  return { counts, loaded, refresh };
}

export function buildMyLinks(t, counts) {
  return MY_CONTENT_TYPES
    .filter((type) => Number(counts?.[type.countKey] || 0) > 0)
    .map((type) => ({
      value: type.value,
      to: type.to,
      count: Number(counts[type.countKey] || 0),
      label: t(type.labelKey, type.fallback),
    }));
}

export default function MyContentLinks() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { counts, loaded } = useMyContentCounts(user?.id, Boolean(user));
  const links = buildMyLinks(t, counts);

  if (!user || !loaded || links.length === 0) return null;

  return (
    <Shelf title={t('social.myContents', 'My contents')}>
      <div className="quick-grid">
        {links.map((link) => (
          <Link className="quick-card" key={link.value} to={link.to}>
            <span className="quick-icon" aria-hidden="true">{String(link.label).slice(0, 1)}</span>
            <div>
              <p className="eyebrow">{link.count}</p>
              <h3>{link.label}</h3>
              <p>{t('common.view', 'View')}</p>
            </div>
          </Link>
        ))}
      </div>
    </Shelf>
  );
}
