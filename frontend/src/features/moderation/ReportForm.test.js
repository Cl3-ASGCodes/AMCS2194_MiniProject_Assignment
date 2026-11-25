import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReportForm from './ReportForm';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../api/client', () => ({
  errorMessage: (err) => err.message,
}));
jest.mock('../../api/modules', () => ({
  moderation: { createReport: jest.fn() },
}));

import { moderation } from '../../api/modules';

describe('ReportForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    moderation.createReport.mockResolvedValue({ data: { id: 1 } });
  });

  it('submits a report with the target and category', async () => {
    render(<ReportForm targetType="feed_post" targetId={5} variant="inline" />);
    fireEvent.click(screen.getByRole('button', { name: 'moderation.report' }));
    fireEvent.change(screen.getByLabelText('moderation.reportCategory'), { target: { value: 'copyright' } });
    fireEvent.change(screen.getByLabelText('moderation.reportReason'), { target: { value: 'copied content' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.reportSubmit' }));

    await waitFor(() => expect(moderation.createReport).toHaveBeenCalledWith({
      targetType: 'feed_post', targetId: 5, category: 'copyright', reason: 'copied content',
    }));
    expect(await screen.findByText('moderation.reportCreated')).toBeTruthy();
  });

  it('submits scam reports with an attributed user', async () => {
    render(<ReportForm targetType="content" targetId={7} reportedUserId={42} variant="inline" />);
    fireEvent.click(screen.getByRole('button', { name: 'moderation.report' }));
    fireEvent.change(screen.getByLabelText('moderation.reportCategory'), { target: { value: 'scam' } });
    fireEvent.change(screen.getByLabelText('moderation.reportReason'), { target: { value: 'fake storefront' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.reportSubmit' }));

    await waitFor(() => expect(moderation.createReport).toHaveBeenCalledWith({
      targetType: 'content', targetId: 7, category: 'scam', reason: 'fake storefront', reportedUserId: 42,
    }));
  });

  it('rejects short reasons before calling the API', () => {
    render(<ReportForm targetType="forum_thread" targetId={9} variant="inline" />);
    fireEvent.click(screen.getByRole('button', { name: 'moderation.report' }));
    fireEvent.change(screen.getByLabelText('moderation.reportReason'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.reportSubmit' }));

    expect(screen.getByText('moderation.reportTooShort')).toBeTruthy();
    expect(moderation.createReport).not.toHaveBeenCalled();
  });

  it('submits from a modal and shows a status dialog on success', async () => {
    render(<ReportForm targetType="forum_thread" targetId={12} variant="modal" />);
    fireEvent.click(screen.getByRole('button', { name: 'moderation.report' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('moderation.reportReason'), { target: { value: 'needs review' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.reportSubmit' }));

    await waitFor(() => expect(moderation.createReport).toHaveBeenCalledWith({
      targetType: 'forum_thread', targetId: 12, category: 'inappropriate', reason: 'needs review',
    }));
    expect(await screen.findByText('moderation.reportCreated')).toBeTruthy();
    expect(screen.queryByLabelText('moderation.reportReason')).toBeNull();
  });

  it('renders only the invoker in the default mode', () => {
    render(<ReportForm targetType="forum_thread" targetId={14} />);
    expect(screen.getByRole('button', { name: 'moderation.report' })).toBeTruthy();
    expect(screen.queryByLabelText('moderation.reportReason')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
