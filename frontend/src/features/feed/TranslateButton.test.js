import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../api/client', () => ({ errorMessage: (err) => err.message }));
jest.mock('../../api/modules', () => ({ posts: { translate: jest.fn() } }));
const mockNotify = jest.fn();
jest.mock('../../components/Toast', () => ({ useToast: () => ({ notify: mockNotify }) }), { virtual: true });

import { posts } from '../../api/modules';
import TranslateButton from './TranslateButton';

describe('TranslateButton', () => {
  const post = { id: 5, postContent: 'Terima kasih' };

  beforeEach(() => {
    jest.clearAllMocks();
    posts.translate.mockResolvedValue({ data: { translatedContent: 'Thank you' } });
  });

  it('translates a post, shows the result locally and notifies success', async () => {
    const { container } = render(<TranslateButton post={post} notice="credit needed" />);
    expect(screen.getByText('credit needed').className).toContain('muted');

    fireEvent.click(screen.getByRole('button', { name: 'posts.translate' }));

    expect(posts.translate).toHaveBeenCalledWith(5, { target: 'en' });
    expect(await screen.findByText('Thank you')).toBeTruthy();
    expect(container.querySelector('.post-translation').textContent).toContain('posts.translated');
    expect(mockNotify).toHaveBeenCalledWith('posts.translated', 'success');
    expect(posts.update).toBeUndefined();
  });

  it('shows a busy label and reports translation failures', async () => {
    posts.translate.mockRejectedValueOnce(new Error('service offline'));
    render(<TranslateButton post={post} target="ja" />);

    fireEvent.click(screen.getByRole('button', { name: 'posts.translate' }));
    expect(screen.getByText('posts.translating')).toBeTruthy();

    await waitFor(() => expect(mockNotify).toHaveBeenCalledWith('posts.translateFailed: service offline', 'error'));
    expect(document.querySelector('.post-translation')).toBeNull();
    expect(posts.translate).toHaveBeenCalledWith(5, { target: 'ja' });
  });

  it('renders nothing when disabled or missing post content', () => {
    const { container, rerender } = render(<TranslateButton post={post} disabled />);
    expect(container.firstChild).toBeNull();

    rerender(<TranslateButton post={{ id: 5, postContent: '' }} />);
    expect(container.firstChild).toBeNull();
  });
});
