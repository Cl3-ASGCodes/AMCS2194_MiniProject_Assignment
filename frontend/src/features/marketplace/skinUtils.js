export function skinGradient(skin) {
  const seed = `${skin?.id ?? ''}|${skin?.itemName ?? ''}`;
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = ((hash << 5) - hash + seed.charCodeAt(index)) | 0;
  const hue = Math.abs(hash) % 360;
  return `linear-gradient(135deg, hsl(${hue}, 68%, 34%), hsl(${(hue + 52) % 360}, 72%, 18%))`;
}

export function isOwnedSkin(skin, ownedIds = []) {
  if (!skin) return false;
  return ownedIds.includes(String(skin.id)) || Boolean(skin.owned ?? skin.isOwned ?? skin.purchased ?? skin.hasPurchase);
}

export function isActiveSkin(skin, profileSkin) {
  if (!skin) return false;
  const id = skin.id ?? skin.itemName;
  if (id === undefined || id === null) return false;
  const profileSkinId = profileSkin?.id ?? profileSkin;
  if (profileSkin === undefined || profileSkin === null) return false;
  return String(profileSkin) === String(id) || String(profileSkinId) === String(skin.id);
}

export function resolveSelectedSkin(rows, previewId, profileSkin, fallbackId = null) {
  const list = Array.isArray(rows) ? rows : [];
  if (previewId !== null && previewId !== undefined) {
    const preview = list.find((skin) => String(skin.id) === String(previewId));
    if (preview) return preview;
  }
  const active = list.find((skin) => isActiveSkin(skin, profileSkin));
  if (active) return active;
  if (fallbackId !== null && fallbackId !== undefined) {
    const fallback = list.find((skin) => String(skin.id) === String(fallbackId));
    if (fallback) return fallback;
  }
  return list[0] || null;
}
