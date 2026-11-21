import { useCallback, useEffect, useRef, useState } from 'react';
import { admin } from '../../api/modules';

const CACHE_TTL = 30_000;
const cache = new Map();

const initialSection = () => ({ data: null, meta: null, loading: true, error: '' });
const isAbort = (err) => err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError';

const readCache = (key) => {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at > CACHE_TTL) return null;
  return hit;
};

export default function useAdminDashboardData(params) {
  const [sections, setSections] = useState({
    overview: initialSection(),
    ads: initialSection(),
    reports: initialSection(),
    errors: initialSection(),
  });
  const controllers = useRef({});

  const loadSection = useCallback(async (name, loader, sectionParams, force = false) => {
    controllers.current[name]?.abort();
    const controller = new AbortController();
    controllers.current[name] = controller;
    const key = JSON.stringify([name, sectionParams]);
    const cached = force ? null : readCache(key);

    if (cached) {
      setSections((current) => ({ ...current, [name]: { data: cached.value, meta: cached.meta, loading: false, error: '' } }));
      return cached.value;
    }

    setSections((current) => ({ ...current, [name]: { ...current[name], loading: true, error: '' } }));
    try {
      const result = await loader(sectionParams, { signal: controller.signal });
      const value = result?.data !== undefined ? result.data : result;
      const meta = result?.meta ?? null;
      cache.set(key, { at: Date.now(), value, meta });
      if (controllers.current[name] === controller) {
        setSections((current) => ({ ...current, [name]: { data: value, meta, loading: false, error: '' } }));
      }
      return value;
    } catch (err) {
      if (isAbort(err) || controller.signal.aborted) return null;
      if (controllers.current[name] === controller) {
        setSections((current) => ({ ...current, [name]: { ...current[name], loading: false, error: err?.message || 'Request failed' } }));
      }
      return null;
    } finally {
      if (controllers.current[name] === controller && !controller.signal.aborted) {
        setSections((current) => ({ ...current, [name]: { ...current[name], loading: false } }));
      }
    }
  }, []);

  const loaders = useCallback(() => ({
    overview: admin.dashboardOverview,
    ads: admin.dashboardAds,
    reports: admin.dashboardReports,
    errors: admin.dashboardErrors,
  }), []);

  const loadAll = useCallback((force = false) => {
    const map = loaders();
    return Promise.allSettled([
      loadSection('overview', map.overview, params, force),
      loadSection('ads', map.ads, params, force),
      loadSection('reports', map.reports, params, force),
      loadSection('errors', map.errors, params, force),
    ]);
  }, [loadSection, loaders, params]);

  useEffect(() => {
    loadAll();
    return () => Object.values(controllers.current).forEach((controller) => controller.abort());
  }, [loadAll]);

  const retry = useCallback((name) => loadSection(name, loaders()[name], params, true), [loadSection, loaders, params]);
  const refresh = useCallback(() => loadAll(true), [loadAll]);

  return { sections, refresh, retry };
}
