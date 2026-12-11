import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ArtworkModal from './ArtworkModal';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => (typeof fallback === 'string' ? fallback : key) }),
}));
jest.mock('../../api/client', () => ({
  __esModule: true,
  default: { post: jest.fn(), patch: jest.fn() },
  errorMessage: (err) => err.message,
  fieldErrors: () => ({}),
}));

import api from '../../api/client';

const SIGNED_URL = `https://bucket.s3.us-east-1.amazonaws.com/artworks/skyline.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=${'x'.repeat(600)}`;

const editingArtwork = () => ({
  id: 7,
  title: 'Skyline',
  description: 'Neon city',
  tags: 'city',
  visibility: 'public',
  mediaUrl: SIGNED_URL,
  frameSize: '1920x1080',
  dateTaken: null,
  creator: { id: 3, username: 'artist' },
});

describe('ArtworkModal editing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.patch.mockResolvedValue({});
    api.post.mockResolvedValue({});
  });

  it('does not resubmit the signed media URL when editing other fields', async () => {
    const onSave = jest.fn();
    render(<ArtworkModal artwork={editingArtwork()} onClose={jest.fn()} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Skyline at dusk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
    const [path, payload] = api.patch.mock.calls[0];
    expect(path).toBe('/artworks/7');
    expect(payload.title).toBe('Skyline at dusk');
    expect(payload).not.toHaveProperty('mediaUrl');
    expect(onSave).toHaveBeenCalled();
  });
});
