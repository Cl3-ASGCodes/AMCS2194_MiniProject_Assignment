import { useTranslation } from 'react-i18next';

// Placeholder: shows which backend modules exist in this build. Replace each planned row with its feature page.
const MODULES = [
  ['Auth: register, login, refresh, email verify, password reset', true],
  ['Users: profile, settings, avatar, delete account', true],
  ['Uploads: presigned direct-to-storage', true],
  ['Notifications: list, unread count, real-time', true],
  ['Artwork portfolio (M3)', false], ['Comic and novel reader (M2)', false], ['Subscriptions, tips, commissions (M4)', false],
  ['Social feed (M5)', false], ['Forum (M6)', false], ['Reports (M7)', false], ['Admin and ads (M8)', false], ['Chat', false],
];

export default function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="card">
      <h1>{t('appName')}</h1>
      <p className="muted">{t('home.intro')}</p>
      <ul className="modules">
        {MODULES.map(([name, ready]) => (
          <li key={name}><span className={ready ? 'pill ready' : 'pill'}>{ready ? t('home.ready') : t('home.planned')}</span> {name}</li>
        ))}
      </ul>
    </div>
  );
}
