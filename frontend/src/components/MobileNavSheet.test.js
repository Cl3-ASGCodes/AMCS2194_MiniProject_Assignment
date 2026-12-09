import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MobileNavSheet from './MobileNavSheet';
import ShellBottomNav from './ShellBottomNav';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

const groups = [
  {
    key: 'explore', label: 'ux.explore', icon: 'compass',
    links: [
      { to: '/library', label: 'nav.library', icon: 'book' },
      { to: '/tiers', label: 'links.tiers', icon: 'sparkles' },
    ],
  },
  {
    key: 'mySpace', label: 'ux.mySpace', icon: 'profile',
    links: [{ to: '/messages', label: 'nav.messages', icon: 'comment' }],
  },
];

describe('MobileNavSheet', () => {
  it('renders all grouped destinations and closes on link click or Escape', () => {
    const onClose = jest.fn();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MobileNavSheet open onClose={onClose} groups={groups} signedIn />
      </MemoryRouter>,
    );

    expect(screen.getByText('nav.library').closest('a').getAttribute('href')).toBe('/library');
    expect(screen.getByText('nav.messages').closest('a').getAttribute('href')).toBe('/messages');
    expect(screen.queryByText('nav.login')).toBeNull();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('links.tiers'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens search from the sheet when onSearch is provided', () => {
    const onSearch = jest.fn();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MobileNavSheet open onClose={jest.fn()} onSearch={onSearch} groups={groups} signedIn />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'ux.searchPosts' }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it('shows login/register for guests', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MobileNavSheet open onClose={jest.fn()} groups={groups} signedIn={false} />
      </MemoryRouter>,
    );

    expect(screen.getByText('nav.login').closest('a').getAttribute('href')).toBe('/login');
    expect(screen.getByText('nav.register').closest('a').getAttribute('href')).toBe('/register');
  });

  it('renders nothing when closed', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <MobileNavSheet open={false} onClose={jest.fn()} groups={groups} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('ShellBottomNav', () => {
  it('renders links plus a menu button when onMenu is provided', () => {
    const onMenu = jest.fn();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ShellBottomNav links={[{ to: '/', label: 'nav.home', icon: 'home' }]} onMenu={onMenu} menuOpen />
      </MemoryRouter>,
    );

    const menuButton = screen.getByRole('button', { name: 'ux.menu' });
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(menuButton);
    expect(onMenu).toHaveBeenCalledTimes(1);
  });
});
