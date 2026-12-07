import Icon from '../../components/Icon';

export default function AuthShell({ children }) {
  return (
    <div className="auth-layout">
      <aside className="auth-art" aria-hidden="true">
        <div className="auth-art-grid" />
        <div className="auth-art-mark"><Icon name="sparkles" size={32} /></div>
        <div className="auth-art-stack">
          <span className="auth-art-pill"><Icon name="compass" size={18} /></span>
          <span className="auth-art-pill"><Icon name="market" size={18} /></span>
          <span className="auth-art-pill"><Icon name="forum" size={18} /></span>
        </div>
        <div className="auth-art-orbit" />
      </aside>
      <div className="auth-panel">{children}</div>
    </div>
  );
}
