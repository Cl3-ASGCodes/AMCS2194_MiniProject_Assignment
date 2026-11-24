import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Icon from './Icon';
import IconButton from './IconButton';
import MediaFrame from './MediaFrame';
import Surface from './Surface';
import { Tabs } from './ui';

describe('Icon', () => {
  it('renders a named inline icon with an accessible title', () => {
    render(<Icon name="home" title="Home" className="nav-icon" />);
    const icon = screen.getByRole('img', { name: 'Home' });

    expect(icon.classList.contains('icon')).toBe(true);
    expect(icon.classList.contains('nav-icon')).toBe(true);
    expect(icon.getAttribute('width')).toBe('20');
    expect(icon.querySelector('path')).toBeTruthy();
  });

  it('renders nothing for an unknown icon name', () => {
    const { container } = render(<Icon name="missing-icon" />);
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('MediaFrame', () => {
  it('renders a lazy image with the requested ratio', () => {
    render(<MediaFrame src="https://example.test/cover.png" alt="Cover" ratio="hero" />);
    const frame = document.querySelector('.media-frame--hero');
    const image = screen.getByAltText('Cover');

    expect(frame).toBeTruthy();
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.getAttribute('decoding')).toBe('async');
  });

  it('shows a labelled fallback when no source is available', () => {
    render(<MediaFrame label="Creator cover" icon="profile" />);

    expect(document.querySelector('.media-frame__fallback')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Creator cover' })).toBeTruthy();
  });

  it('shows the fallback when the image fails to load', () => {
    render(<MediaFrame src="/broken.png" alt="Broken" label="Unavailable" />);
    fireEvent.error(screen.getByAltText('Broken'));

    expect(screen.getByRole('img', { name: 'Unavailable' })).toBeTruthy();
  });
});

describe('IconButton', () => {
  it('renders an accessible button with an inline icon', () => {
    render(<IconButton icon="settings" label="Open settings" aria-pressed="true" />);
    const button = screen.getByRole('button', { name: 'Open settings' });

    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')).toBeTruthy();
  });
});

describe('Surface', () => {
  it('renders a themed surface with the requested element and classes', () => {
    render(<Surface as="article" tone="raised" className="feature">Body</Surface>);
    const surface = document.querySelector('article.feature');

    expect(surface).toBeTruthy();
    expect(surface.classList.contains('ui-surface')).toBe(true);
    expect(surface.classList.contains('ui-surface--raised')).toBe(true);
    expect(surface.classList.contains('ui-surface--padded')).toBe(true);
  });
});

describe('Tabs', () => {
  function TabsHarness() {
    const [value, setValue] = useState('first');
    return (
      <Tabs
        label="Example tabs"
        value={value}
        onChange={setValue}
        tabs={[
          { value: 'first', label: 'First tab' },
          { value: 'second', label: 'Second tab' },
        ]}
      />
    );
  }

  it('moves selection with arrow keys', () => {
    render(<TabsHarness />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'First tab' }), { key: 'ArrowRight' });

    const second = screen.getByRole('tab', { name: 'Second tab' });
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(second);
  });
});
