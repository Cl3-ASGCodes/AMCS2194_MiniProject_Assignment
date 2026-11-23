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

  const setContent = (value) => fireEvent.change(screen.getByLabelText('posts.postContent'), { target: { value } });

  it('creates a post with a media URL and clears the form', async () => {
    const onCreated = jest.fn();
    render(<PostComposer onCreated={onCreated} />);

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
    await waitFor(() => expect(screen.getByLabelText('posts.postContent').value).toBe(''));
    expect(screen.getByText('0/500')).toBeTruthy();
  });

  it('uploads a selected file and sends its key instead of a media URL', async () => {
    const { container } = render(<PostComposer compact />);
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

  it('validates locally and reports create failures', async () => {
    render(<PostComposer />);
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    expect(screen.getByText('common.required')).toBeTruthy();
    expect(posts.create).not.toHaveBeenCalled();

    setContent('bad content');
    posts.create.mockRejectedValueOnce(new Error('create failed'));
    fireEvent.click(screen.getByRole('button', { name: 'posts.create' }));

    expect(await screen.findByText('create failed')).toBeTruthy();
    expect(mockNotify).toHaveBeenCalledWith('posts.createFailed', 'error');
  });

  it('respects disabled mode', () => {
    render(<PostComposer disabled />);

    expect(screen.getByRole('button', { name: 'posts.create' }).disabled).toBe(true);
    expect(screen.getByLabelText('posts.attachImage').disabled).toBe(true);
    expect(screen.getByLabelText('posts.postContent').disabled).toBe(true);
  });
});
