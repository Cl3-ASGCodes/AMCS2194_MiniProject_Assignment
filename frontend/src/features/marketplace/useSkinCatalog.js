import { useMemo } from 'react';
import { errorMessage } from '../../api/client';
import { purchases, skins } from '../../api/modules';
import { pagedMeta, pagedRows } from '../../components/ui';
import useAsyncSections from '../../hooks/useAsyncSections';

export default function useSkinCatalog(userId, page = 1, enabled = true, limit = null) {
  const loaders = useMemo(() => ({
    list: (params, { signal }) => (
      enabled ? skins.list(params, { signal }) : { data: [], meta: null }
    ),
    owned: async (params, { signal }) => {
      if (!enabled || !params?.userId) return { data: [] };
      const result = await purchases.mine({ limit: 100 }, { signal });
      const rows = Array.isArray(result?.data) ? result.data : (result?.data?.data || []);
      return { data: rows.filter((row) => row.paymentStatus === 'paid').map((row) => String(row.itemId)) };
    },
  }), [enabled]);

  const params = useMemo(() => ({
    list: enabled
      ? { ...(limit ? { limit } : {}), ...(page > 1 ? { page } : {}) }
      : { enabled: false },
    owned: { userId, enabled },
  }), [page, limit, userId, enabled]);

  const { sections, retry, refresh } = useAsyncSections(loaders, params, { formatError: errorMessage });
  const rows = pagedRows(sections.list.data);
  const meta = pagedMeta(sections.list);
  const ownedIds = Array.isArray(sections.owned.data) ? sections.owned.data : [];

  return { sections, rows, meta, ownedIds, retry, refresh };
}
