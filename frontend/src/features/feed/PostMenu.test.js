import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../moderation/ReportLink', () => ({ targetType, targetId, reportedUserId }) => (
  <a href={`/reports?targetType=${targetType}&targetId=${targetId}&reportedUserId=${reportedUserId}`}>{`report:${targetType}:${targetId}`}</a>
));
jest.mock('./TranslateButton', () => ({ post, target, notice }) => (
  <span>{`translate:${post.id}:${target}:${notice || ''}`}</span>
));

import PostMenu from './PostMenu';

describe('PostMenu', () => {
  const post = { id: 5, authorId: 9, postContent: 'body' };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('exposes edit, delete, report and translate actions in a labelled menu', async () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const { container } = render(
      <PostMenu
        post={post}
        canManage
        canReport
        onEdit={onEdit}
        onDelete={onDelete}
        translateTarget="ja"
        translateNotice="1 credit"
      />,
    );

    const menu = container.querySelector('.post-menu');
    expect(menu.tagName).toBe('DETAILS');
    expect(menu.getAttribute('aria-label')).toBe('common.postMenu');
    expect(screen.getByText('common.postMenu')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'posts.edit' }));
    expect(onEdit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'posts.delete' }));
    expect(await screen.findByText('posts.confirmDelete')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'common.confirm' }));
    expect(onDelete).toHaveBeenCalledTimes(1);

    const reportLink = screen.getByRole('link', { name: 'report:feed_post:5' });
    expect(reportLink.getAttribute('href')).toBe('/reports?targetType=feed_post&targetId=5&reportedUserId=9');
    expect(screen.getByText('translate:5:ja:1 credit')).toBeTruthy();
  });

  it('hides management and translation when not allowed and disables a busy delete', () => {
    render(<PostMenu post={post} canManage onDelete={jest.fn()} deleteBusy canTranslate={false} />);

    expect(screen.queryByRole('button', { name: 'posts.edit' })).toBeNull();
    expect(screen.getByRole('button', { name: 'posts.delete' }).disabled).toBe(true);
    expect(screen.queryByText(/translate:/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'report:feed_post:5' })).toBeNull();
  });
});
