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
    render(<ReportForm targetType="feed_post" targetId={5} />);
    fireEvent.click(screen.getByRole('button', { name: 'moderation.report' }));
    fireEvent.change(screen.getByLabelText('moderation.reportCategory'), { target: { value: 'copyright' } });
    fireEvent.change(screen.getByLabelText('moderation.reportReason'), { target: { value: 'copied content' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.reportSubmit' }));

    await waitFor(() => expect(moderation.createReport).toHaveBeenCalledWith({
      targetType: 'feed_post', targetId: 5, category: 'copyright', reason: 'copied content',
    }));
    expect(await screen.findByText('moderation.reportCreated')).toBeTruthy();
  });

  it('rejects short reasons before calling the API', () => {
    render(<ReportForm targetType="forum_thread" targetId={9} />);
    fireEvent.click(screen.getByRole('button', { name: 'moderation.report' }));
    fireEvent.change(screen.getByLabelText('moderation.reportReason'), { target: { value: 'bad' } });
    fireEvent.click(screen.getByRole('button', { name: 'moderation.reportSubmit' }));

    expect(screen.getByText('moderation.reportTooShort')).toBeTruthy();
    expect(moderation.createReport).not.toHaveBeenCalled();
  });
});
