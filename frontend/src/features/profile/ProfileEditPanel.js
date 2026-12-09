import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, fieldErrors } from '../../api/client';
import { moderation, skins, uploads, users } from '../../api/modules';
import { useAuth } from '../../auth/AuthContext';
import Field from '../../components/Field';
import { Avatar, FormNotice, FormPartial, InlineAlert } from '../../components/ui';
import SkinSelectionPanel from '../marketplace/SkinSelectionPanel';
import useSkinCatalog from '../marketplace/useSkinCatalog';
import useResponsivePageSize from '../../hooks/useResponsivePageSize';
import { isOwnedSkin } from '../marketplace/skinUtils';

export default function ProfileEditPanel({ onSaved }) {
  const { user, setUser, reloadUser } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ displayName: user?.displayName || '', bio: user?.bio || '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedProfile, setSavedProfile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [stagedSkin, setStagedSkin] = useState(null);
  const [skinSaving, setSkinSaving] = useState(false);
  const [skinError, setSkinError] = useState('');
  const [page, setPage] = useState(1);
  const [violation, setViolation] = useState(null);
  const file = useRef(null);
  const defaultSkin = useMemo(() => ({ id: null, itemName: t('skins.none'), default: true, price: 0 }), [t]);
  const skinLimit = useResponsivePageSize({
    minItemWidth: 180,
    gap: 10,
    itemHeight: 260,
    minRows: 2,
    maxRows: 3,
    min: 4,
    max: 24,
  });
  const { sections, rows, meta, ownedIds, retry } = useSkinCatalog(user?.id, page, open, skinLimit);

  useEffect(() => {
    if (!open) setForm({ displayName: user?.displayName || '', bio: user?.bio || '' });
  }, [user?.displayName, user?.bio, open]);

  useEffect(() => {
    if (!user?.id) return undefined;
    let active = true;
    moderation.myViolations()
      .then((result) => { if (active) setViolation(result?.data ?? result); })
      .catch(() => {});
    return () => { active = false; };
  }, [user?.id]);

  const busy = saving || skinSaving || uploading;

  const resetOverlayState = () => {
    setForm({ displayName: user?.displayName || '', bio: user?.bio || '' });
    setErrors({});
    setMsg('');
    setError('');
    setSkinError('');
    setSavedProfile(null);
    setStagedSkin(null);
    setPage(1);
  };

  const handleOpenChange = (next) => {
    if (busy) return;
    setOpen(next);
    if (next) resetOverlayState();
    else setStagedSkin(null);
  };

  const applyResult = (result) => {
    const next = result?.data ?? result;
    setUser?.(next);
    setMsg(t('saved'));
    onSaved?.(next);
  };

  const stageSkin = (id) => {
    setSkinError('');
    if (id === null || id === undefined) {
      setStagedSkin(defaultSkin);
      return;
    }
    const skin = rows.find((row) => String(row.id) === String(id));
    if (skin && isOwnedSkin(skin, ownedIds)) setStagedSkin(skin);
  };

  const commitSkin = async () => {
    if (!stagedSkin) return null;
    setSkinSaving(true);
    try {
      if (stagedSkin.default) await skins.reset();
      else await skins.apply(stagedSkin.id);
      await reloadUser?.();
      setStagedSkin(null);
      return stagedSkin.default ? null : stagedSkin;
    } catch (err) {
      setSkinError(errorMessage(err));
      return undefined;
    } finally {
      setSkinSaving(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setMsg(''); setError(''); setErrors({}); setSkinError('');

    const profileDirty = !savedProfile
      || savedProfile.displayName !== form.displayName
      || savedProfile.bio !== form.bio;
    let nextUser = null;

    if (profileDirty) {
      setSaving(true);
      try {
        const result = await users.updateMe({ displayName: form.displayName, bio: form.bio });
        nextUser = result?.data ?? result;
        setUser?.(nextUser);
        setSavedProfile({ displayName: form.displayName, bio: form.bio });
      } catch (err) {
        setErrors(fieldErrors(err));
        setError(errorMessage(err));
        return;
      } finally {
        setSaving(false);
      }
    }

    if (stagedSkin) {
      const committedSkin = await commitSkin();
      if (committedSkin === undefined) return;
      if (committedSkin && nextUser) nextUser = { ...nextUser, profileSkin: committedSkin };
    }

    setMsg(t('saved'));
    onSaved?.(nextUser);
  };

  const upload = async (event) => {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setMsg(''); setError(''); setUploading(true);
    try {
      const signed = await uploads.presign({ kind: 'avatar', contentType: selected.type, size: selected.size });
      const payload = signed?.data ?? signed;
      const response = await fetch(payload.uploadUrl, { method: payload.method, headers: payload.headers, body: selected });
      if (!response.ok) throw new Error(`Storage returned ${response.status}`);
      applyResult(await users.updateAvatar({ key: payload.key }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  };

  return (
    <>
      {violation?.count > 0 && (
        <InlineAlert tone="warning">
          <strong>{t('profile.violationTitle')}</strong>{' '}
          {t('profile.violationText', { count: violation.count, recent: violation.recent })}
          {violation.latest && (
            <span>
              {' '}{t('profile.violationAction', {
                action: t(`moderation.actionTaken.${violation.latest.actionTaken}`),
                category: t(`moderation.categoryLabel.${violation.latest.category}`),
              })}
            </span>
          )}
        </InlineAlert>
      )}
      <FormPartial
        mode="popup"
        open={open}
        onOpenChange={handleOpenChange}
        title={t('profile.editTitle')}
        invokerLabel={t('profile.editProfile')}
        invokerClassName="btn ghost"
        size="wide"
        busy={busy}
        closeLabel={t('common.close')}
        footer={(
          <>
            <button type="button" className="ghost" disabled={busy} onClick={() => handleOpenChange(false)}>{t('common.cancel')}</button>
            <button type="submit" form="profile-edit-form" disabled={busy}>{busy ? t('common.saving') : t('save')}</button>
          </>
        )}
      >
        <div className="profile-edit-panel">
          <div className="profile-edit-head">
            <Avatar name={user?.displayName || user?.username} src={user?.avatarUrl} />
            <label className="link">
              {uploading ? t('profile.uploading') : t('profile.avatar')}
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={upload} disabled={uploading} />
            </label>
          </div>
          <form id="profile-edit-form" onSubmit={save}>
            <div className="form-grid">
              <Field label={t('profile.displayName')} value={form.displayName} maxLength={100} onChange={(event) => setForm({ ...form, displayName: event.target.value })} error={errors.displayName} />
              <Field as="textarea" rows={4} label={t('profile.bio')} value={form.bio} maxLength={1000} onChange={(event) => setForm({ ...form, bio: event.target.value })} error={errors.bio} />
            </div>
            <FormNotice error={error} message={msg} />
          </form>
          <h3>{t('skins.title')}</h3>
          {skinError && <InlineAlert tone="error">{skinError}</InlineAlert>}
          <SkinSelectionPanel
            user={user}
            rows={rows}
            meta={meta}
            ownedIds={ownedIds}
            profileSkin={user?.profileSkin}
            selectedSkin={stagedSkin}
            mode="staged"
            canAct={user?.accountStatus === 'active'}
            busy={busy}
            onStage={stageSkin}
            onPageChange={setPage}
            loading={sections.list.loading}
            error={sections.list.error}
            ownedError={sections.owned.error}
            onRetryList={() => retry('list')}
            onRetryOwned={() => retry('owned')}
            compact
          />
        </div>
      </FormPartial>
    </>
  );
}
