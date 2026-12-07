export const pagedRows = (result) => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.data)) return result.data;
  return [];
};

export const pagedMeta = (result) => result?.meta ?? result?.data?.meta ?? null;
