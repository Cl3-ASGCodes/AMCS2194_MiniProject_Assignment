import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
  fieldErrors: (err) => err?.fields || {},
}));
jest.mock('../../api/modules', () => ({ posts: { create: jest.fn() } }));
const mockNotify = jest.fn();
jest.mock('../../components/Toast', () => ({ useToast: () => ({ notify: mockNotify }) }));
jest.mock('./postUpload', () => ({ uploadFile: jest.fn() }));

import { posts } from '../../api/modules';
import { uploadFile } from './postUpload';
import PostComposer from './PostComposer';

describe('PostComposer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    posts.create.mockResolvedValue({ id: 7, postContent: 'new post' });
    uploadFile.mockResolvedValue('posts/7/pic.png');
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
  });

  const openComposer = () => fireEvent.click(screen.getByRole('button', { name: 'posts.composerTitle' }));
  const setContent = (value) => fireEvent.change(screen.getByLabelText('posts.postContent'), { target: { value } });

  it('starts collapsed and expands on press', () => {
    render(<PostComposer />);
    expect(screen.queryByLabelText('posts.postContent')).toBeNull();

    openComposer();

    const textarea = screen.getByLabelText('posts.postContent');
    expect(textarea).toBeTruthy();
    expect(document.activeElement).toBe(textarea);
  });

  it('keeps the composer open when focus stays inside', () => {
    render(<PostComposer />);
    openComposer();

    fireEvent.blur(screen.getByLabelText('posts.postContent'), {
      relatedTarget: screen.getByLabelText('posts.mediaUrl'),
    });

    expect(screen.getByLabelText('posts.postContent')).toBeTruthy();
  });

  it('closes when focus leaves but keeps the draft', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    render(<PostComposer />);
    openComposer();
    setContent('draft');

    fireEvent.blur(screen.getByLabelText('posts.postContent'), { relatedTarget: outside });

    expect(screen.queryByLabelText('posts.postContent')).toBeNull();
    openComposer();
    expect(screen.getByLabelText('posts.postContent').value).toBe('draft');
    outside.remove();
  });

  it('creates a post with a media URL and closes after submit', async () => {
    const onCreated = jest.fn();
    render(<PostComposer onCreated={onCreated} />);
    openComposer();

    setContent('new post');
    expect(screen.getByText('8/500')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('posts.mediaUrl'), { target: { value: 'https://example.com/pic.png' } });
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    await waitFor(() => expect(posts.create).toHaveBeenCalledWith({
      postContent: 'new post',
      mediaUrl: 'https://example.com/pic.png',
    }));
    expect(uploadFile).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith('posts.created', 'success');
    expect(onCreated).toHaveBeenCalledWith({ id: 7, postContent: 'new post' });
    expect(await screen.findByRole('button', { name: 'posts.composerTitle' })).toBeTruthy();
    expect(screen.queryByLabelText('posts.postContent')).toBeNull();

    openComposer();
    expect(screen.getByLabelText('posts.postContent').value).toBe('');
    expect(screen.getByText('0/500')).toBeTruthy();
  });

  it('uploads a selected file and sends its key instead of a media URL', async () => {
    const { container } = render(<PostComposer compact />);
    openComposer();
    const file = new File(['image'], 'pic.png', { type: 'image/png' });

    setContent('with image');
    fireEvent.change(screen.getByLabelText('posts.mediaUrl'), { target: { value: 'https://example.com/old.png' } });
    fireEvent.change(screen.getByLabelText('posts.attachImage'), { target: { files: [file] } });
    expect(screen.getByAltText('posts.imagePreview')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'posts.removeImage' })).toBeTruthy();
    expect(container.querySelector('details')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    await waitFor(() => expect(uploadFile).toHaveBeenCalledWith(file));
    expect(posts.create).toHaveBeenCalledWith({ postContent: 'with image', mediaKey: 'posts/7/pic.png' });
    expect(posts.create.mock.calls[0][0]).not.toHaveProperty('mediaUrl');
    await waitFor(() => expect(screen.queryByAltText('posts.imagePreview')).toBeNull());
  });

  it('validates locally and reports create failures without closing', async () => {
    render(<PostComposer />);
    openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    expect(screen.getByText('common.required')).toBeTruthy();
    expect(posts.create).not.toHaveBeenCalled();
    expect(screen.getByLabelText('posts.postContent')).toBeTruthy();

    setContent('bad content');
    posts.create.mockRejectedValueOnce(new Error('create failed'));
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    expect(await screen.findByText('create failed')).toBeTruthy();
    expect(mockNotify).toHaveBeenCalledWith('posts.createFailed', 'error');
    expect(screen.getByLabelText('posts.postContent')).toBeTruthy();
  });

  it('respects disabled mode', () => {
    render(<PostComposer disabled />);

    const launch = screen.getByRole('button', { name: 'posts.composerTitle' });
    expect(launch.disabled).toBe(true);
    fireEvent.click(launch);
    expect(screen.queryByLabelText('posts.postContent')).toBeNull();
  });
});
