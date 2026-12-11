import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Tabs } from '../../components/ui';
import ContentManagePanel from '../content/ContentManagePanel';
import CreatorItemManagePage from '../marketplace/CreatorItemManagePage';
import CreatorTierManagePage from '../marketplace/CreatorTierManagePage';
import MyArtworksPanel from './MyArtworksPanel';

export const MY_CONTENT_TYPES = [
  { value: 'myGallery', countKey: 'gallery', labelKey: 'social.myGallery', fallback: 'My Gallery' },
  { value: 'myLibrary', countKey: 'library', labelKey: 'social.myLibrary', fallback: 'My Library' },
  { value: 'myTiers', countKey: 'tiers', labelKey: 'social.myTiers', fallback: 'My Tiers' },
  { value: 'myItems', countKey: 'items', labelKey: 'social.myItems', fallback: 'My Items' },
];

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
  const [counts, setCounts] = useState({ gallery: 0, library: 0, tiers: 0, items: 0 });
  const [loaded, setLoaded] = useState(false);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled || !userId) {
      setCounts({ gallery: 0, library: 0, tiers: 0, items: 0 });
      setLoaded(false);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const [gallery, library, tiers, items] = await Promise.all([
        probeTotal('/artworks', { creatorId: userId, limit: 1, page: 1 }, ['rows', 'data']),
        probeTotal('/contents', { creatorId: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/tiers', { creator_id: userId, limit: 1, page: 1 }, ['data', 'rows']),
        probeTotal('/items', { creator_id: userId, limit: 1, page: 1 }, ['data', 'rows']),
      ]);
      if (cancelled) return;
      setCounts({ gallery, library, tiers, items });
      setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, [userId, enabled, nonce]);

  return { counts, loaded, refresh };
}

export function buildMyTabs(t, counts) {
  return MY_CONTENT_TYPES
    .filter((type) => Number(counts?.[type.countKey] || 0) > 0)
    .map((type) => ({ value: type.value, label: t(type.labelKey, type.fallback) }));
}

export function MyContentPanel({ tab, onChanged }) {
  switch (tab) {
    case 'myGallery':
      return <MyArtworksPanel onChanged={onChanged} />;
    case 'myLibrary':
      return <ContentManagePanel onChanged={onChanged} />;
    case 'myTiers':
      return <CreatorTierManagePage embedded onChanged={onChanged} />;
    case 'myItems':
      return <CreatorItemManagePage embedded onChanged={onChanged} />;
    default:
      return null;
  }
}

export default function MyContentTabs({ fallback = null }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { counts, loaded, refresh } = useMyContentCounts(user?.id, Boolean(user));
  const tabs = useMemo(() => buildMyTabs(t, counts), [t, counts]);
  const [tab, setTab] = useState('myLibrary');

  useEffect(() => {
    if (!loaded) return;
    if (tabs.length && !tabs.some((entry) => entry.value === tab)) {
      setTab(tabs.some((entry) => entry.value === 'myLibrary') ? 'myLibrary' : tabs[0].value);
    }
  }, [loaded, tabs, tab]);

  if (!user || !loaded || tabs.length === 0) return fallback;

  return (
    <div>
      <Tabs label={t('social.myContents', 'My contents')} value={tab} onChange={setTab} tabs={tabs} />
      <MyContentPanel tab={tab} onChanged={refresh} />
    </div>
  );
}
