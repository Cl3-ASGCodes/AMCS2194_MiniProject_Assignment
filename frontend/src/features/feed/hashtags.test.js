import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderPostContent } from './hashtags';

describe('renderPostContent', () => {
  const renderText = (text) => render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <p>{renderPostContent(text)}</p>
    </MemoryRouter>,
  );

  it('turns Unicode hashtags into links to the posts search', () => {
    renderText('Hello #Art, #日本語 and #a_b!');
    const links = screen.getAllByRole('link');

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/posts?q=${encodeURIComponent('#Art')}`,
      `/posts?q=${encodeURIComponent('#日本語')}`,
      `/posts?q=${encodeURIComponent('#a_b')}`,
    ]);
    expect(links.map((link) => link.textContent)).toEqual(['#Art', '#日本語', '#a_b']);
    links.forEach((link) => expect(link.className).toBe('hashtag'));
  });

  it('keeps surrounding text, newlines and spaces without rendering HTML', () => {
    renderText('first\nsecond  <b>literal</b> #tag');
    const paragraph = screen.getByText(/first/);

    expect(paragraph.textContent).toBe('first\nsecond  <b>literal</b> #tag');
    expect(document.querySelector('b')).toBeNull();
    expect(screen.getByRole('link').getAttribute('href')).toBe(`/posts?q=${encodeURIComponent('#tag')}`);
  });
});
