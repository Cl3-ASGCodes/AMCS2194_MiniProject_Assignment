import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../api/client';

export default function PublicProfilePage() {
  const { username } = useParams();
  const { t } = useTranslation();
  const [profile, setProfile] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setProfile(null); setMissing(false);
    api.get(`/users/${encodeURIComponent(username)}`).then((r) => setProfile(r.data.data)).catch(() => setMissing(true));
  }, [username]);

  if (missing) return <p className="card">{t('profile.notFound')}</p>;
  if (!profile) return <p className="muted">{t('loading')}</p>;
  return (
    <div className="card">
      <div className="profile-head">
        {profile.avatarUrl ? <img className="avatar" src={profile.avatarUrl} alt="" /> : <div className="avatar ph">{profile.username[0].toUpperCase()}</div>}
        <div><h1>{profile.displayName || profile.username}</h1><div className="muted">@{profile.username} · {profile.role}</div></div>
      </div>
      {profile.bio && <p>{profile.bio}</p>}
    </div>
  );
}
