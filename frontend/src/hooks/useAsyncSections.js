import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage as clientErrorMessage } from '../api/client';

export const ASYNC_SECTION_TTL = 30_000;

const cache = new Map();

export const clearAsyncSectionCache = (prefix) => {
  if (!prefix) {
    cache.clear();
    return;
  }
  const marker = JSON.stringify([prefix, null]).slice(0, -5);
  Array.from(cache.keys()).forEach((key) => {
    if (key.startsWith(marker)) cache.delete(key);
  });
};

const fallbackErrorMessage = (err) => (
  err?.response?.data?.error?.message || err?.message || 'Something went wrong'
);

const isAbort = (err) => err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError';

const initialSection = () => ({ data: null, meta: null, loading: true, error: '' });

const readCache = (key) => {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at > ASYNC_SECTION_TTL) return null;
  return hit;
};

const resolveParams = (params, name) => {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return params;
  return Object.prototype.hasOwnProperty.call(params, name) ? params[name] : params;
};

export default function useAsyncSections(loaders, params = null, options = {}) {
  const names = Object.keys(loaders || {});
  const namesKey = names.join('|');
  const paramsKey = JSON.stringify(params ?? null);
  const loadersRef = useRef(loaders);
  const paramsRef = useRef(params);
  const optionsRef = useRef(options);
  loadersRef.current = loaders;
  paramsRef.current = params;
  optionsRef.current = options;

  const [sections, setSections] = useState(() => Object.fromEntries(names.map((name) => [name, initialSection()])));
  const controllers = useRef({});

  const loadSection = useCallback(async (name, force = false) => {
    const loader = loadersRef.current?.[name];
    if (typeof loader !== 'function') return null;

    controllers.current[name]?.abort();
    const controller = new AbortController();
    controllers.current[name] = controller;
    const sectionParams = resolveParams(paramsRef.current, name);
    const key = JSON.stringify([name, sectionParams]);
    const cached = force ? null : readCache(key);

    if (cached) {
      setSections((current) => ({
        ...current,
        [name]: { data: cached.value, meta: cached.meta, loading: false, error: '' },
      }));
      return cached.value;
    }

    setSections((current) => ({
      ...current,
      [name]: { ...(current[name] || initialSection()), loading: true, error: '' },
    }));

    try {
      const result = await loader(sectionParams, { signal: controller.signal });
      const value = result?.data !== undefined ? result.data : result;
      const meta = result?.meta ?? null;
      if (controllers.current[name] === controller && !controller.signal.aborted) {
        cache.set(key, { at: Date.now(), value, meta });
        setSections((current) => ({
          ...current,
          [name]: { data: value, meta, loading: false, error: '' },
        }));
      }
      return value;
    } catch (err) {
      if (isAbort(err) || controller.signal.aborted) return null;
      if (controllers.current[name] === controller) {
        const formatError = optionsRef.current.formatError || clientErrorMessage || fallbackErrorMessage;
        setSections((current) => ({
          ...current,
          [name]: { ...(current[name] || initialSection()), loading: false, error: formatError(err) },
        }));
      }
      return null;
    } finally {
      if (controllers.current[name] === controller && !controller.signal.aborted) {
        setSections((current) => ({
          ...current,
          [name]: { ...(current[name] || initialSection()), loading: false },
        }));
      }
    }
  }, []);

  const loadAll = useCallback((force = false) => (
    Promise.allSettled(namesKey.split('|').filter(Boolean).map((name) => loadSection(name, force)))
  ), [loadSection, namesKey, paramsKey]);

  const retry = useCallback((name) => loadSection(name, true), [loadSection]);
  const refresh = useCallback(() => loadAll(true), [loadAll]);

  useEffect(() => {
    loadAll();
    return () => Object.values(controllers.current).forEach((controller) => controller.abort());
  }, [loadAll]);

  return { sections, loadSection, loadAll, retry, refresh };
}
