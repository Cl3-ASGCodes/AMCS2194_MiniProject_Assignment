import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChapterModal from './ChapterModal';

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

const pdfFile = () => new File(['%PDF-1.4 fake'], 'chapter.pdf', { type: 'application/pdf' });

const renderModal = (props = {}) => {
  const onSave = jest.fn();
  const utils = render(
    <ChapterModal
      contentId={7}
      contentType="novel"
      nextChapterNumber={3}
      onClose={jest.fn()}
      onSave={onSave}
      {...props}
    />,
  );
  return { ...utils, onSave };
};

describe('ChapterModal PDF chapters', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn().mockResolvedValue({ ok: true });
    api.post.mockImplementation((url, body) => {
      if (url === '/uploads/presign' && body?.kind === 'pdf') {
        return Promise.resolve({
          data: { data: { key: 'pdf/9/chapter.pdf', uploadUrl: 'https://storage.test/pdf', method: 'PUT', headers: { 'Content-Type': 'application/pdf' } } },
        });
      }
      if (url === '/uploads/presign') {
        return Promise.resolve({
          data: { data: { key: 'page/9/page-1.png', uploadUrl: 'https://storage.test/page', method: 'PUT', headers: { 'Content-Type': 'image/png' } } },
        });
      }
      return Promise.resolve({ data: { data: { id: 42 } } });
    });
    api.patch.mockResolvedValue({ data: { data: { id: 42 } } });
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('uploads a selected PDF and saves it as pdfKey for a novel', async () => {
    const { container, onSave } = renderModal();

    expect(screen.getByLabelText(/Chapter Content/)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /PDF \(converted to images\)/ }));
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [pdfFile()] } });

    expect(await screen.findByText('chapter.pdf')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/uploads/presign', expect.objectContaining({
      kind: 'pdf',
      contentType: 'application/pdf',
    }));
    expect(global.fetch).toHaveBeenCalledWith('https://storage.test/pdf', expect.objectContaining({ method: 'PUT' }));

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/contents/7/chapters', expect.objectContaining({
        chapterNumber: 3,
        pdfKey: 'pdf/9/chapter.pdf',
      }));
    });
    const payload = api.post.mock.calls.find(([url]) => url === '/contents/7/chapters')[1];
    expect(payload.contentBody).toBeUndefined();
    expect(payload.pages).toBeUndefined();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
  });

  it('requires a PDF file before saving in PDF mode', async () => {
    renderModal({ contentType: 'comic' });

    fireEvent.click(screen.getByRole('radio', { name: /PDF \(converted to images\)/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Choose a PDF file first')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalledWith('/contents/7/chapters', expect.anything());
  });

  it('rejects a non-PDF file in PDF mode', async () => {
    const { container } = renderModal({ contentType: 'comic' });

    fireEvent.click(screen.getByRole('radio', { name: /PDF \(converted to images\)/ }));
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [new File(['hello'], 'notes.txt', { type: 'text/plain' })] },
    });

    expect(await screen.findByText('Please choose a PDF file.')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalledWith('/uploads/presign', expect.objectContaining({ kind: 'pdf' }));
  });

  it('still uploads and saves image pages for comics', async () => {
    const { container, onSave } = renderModal({ contentType: 'comic' });

    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, {
      target: { files: [new File(['fake-png'], 'page-1.png', { type: 'image/png' })] },
    });

    expect(await screen.findByText(/Page 1 \(Uploaded\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/contents/7/chapters', expect.objectContaining({
        pages: [{ key: 'page/9/page-1.png', width: 0, height: 0 }],
      }));
    });
    await waitFor(() => expect(onSave).toHaveBeenCalled());
  });

  it('sends pdfKey when replacing an existing chapter', async () => {
    const { container, onSave } = renderModal({
      contentType: 'comic',
      chapter: { chapterNumber: 2, title: 'Old chapter', contentBody: '', pages: [] },
    });

    fireEvent.click(screen.getByRole('radio', { name: /PDF \(converted to images\)/ }));
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [pdfFile()] } });
    expect(await screen.findByText('chapter.pdf')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/contents/7/chapters/2', expect.objectContaining({
        pdfKey: 'pdf/9/chapter.pdf',
      }));
    });
    await waitFor(() => expect(onSave).toHaveBeenCalled());
  });
});
