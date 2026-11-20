import { fireEvent, render, screen } from '@testing-library/react';
import { ChipFilter, formatDate, formatMoney, ItemCard, LimitedText, PostCard, ReceiptCard, StatusBadge } from './ui';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'en' },
  }),
}));

describe('shared UX primitives', () => {
  it('formats money and dates with Intl', () => {
    expect(formatMoney(12.5, 'MYR', 'en')).toContain('12.50');
    expect(formatDate('2026-01-02T00:00:00Z', 'en')).toContain('2026');
  });

  it('renders chip filters with active state and change callbacks', () => {
    const onChange = jest.fn();
    render(
      <ChipFilter
        label="Type"
        value="skin"
        onChange={onChange}
        options={[{ value: '', label: 'All' }, { value: 'skin', label: 'Skin' }]}
      />,
    );
    const all = screen.getByRole('button', { name: 'All' });
    const skin = screen.getByRole('button', { name: 'Skin' });
    expect(skin.getAttribute('aria-pressed')).toBe('true');
    expect(all.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(all);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('shows status and complete payment breakdown on receipts', () => {
    render(
      <ReceiptCard
        title="checkout.success"
        tone="success"
        status="ux.statusPaid"
        charge={{
          amountBaseMYR: 10,
          platformFeeMYR: 0.6,
          amountCharged: 10.6,
          currency: 'MYR',
          route: 'local-my',
        }}
        rows={[{ label: 'checkout.ref', value: 'mock_1' }]}
      />,
    );
    expect(screen.getByText('ux.statusPaid')).toBeTruthy();
    expect(screen.getByText('ux.baseMYR')).toBeTruthy();
    expect(screen.getByText('ux.platformFee')).toBeTruthy();
    expect(screen.getByText('ux.paymentRoute')).toBeTruthy();
    expect(screen.getByText('checkout.ref')).toBeTruthy();
    expect(screen.getByText('local-my')).toBeTruthy();
  });

  it('keeps full text while adding truncation classes and native titles', () => {
    const longText = 'SuperLongUnbrokenToken中文😀WithoutAnySpaces0123456789';
    const { container } = render(<LimitedText>{longText}</LimitedText>);
    const element = container.firstChild;
    expect(element.textContent).toBe(longText);
    expect(element.className).toContain('truncate');
    expect(element.getAttribute('title')).toBe(longText);
  });

  it('passes React node children through without converting them to text', () => {
    const { container } = render(<LimitedText className="custom"><strong>Node value</strong></LimitedText>);
    const element = container.firstChild;
    expect(element.className).toBe('custom');
    expect(element.querySelector('strong').textContent).toBe('Node value');
  });

  it('truncates long status labels with the full label as title', () => {
    const label = 'AStatusLabelThatIsFarTooLongForItsBadge';
    const { container } = render(<StatusBadge tone="info">{label}</StatusBadge>);
    const inner = container.querySelector('.status-badge span');
    expect(inner.className).toContain('truncate');
    expect(inner.getAttribute('title')).toBe(label);
  });

  it('constrains item cards while preserving full names and descriptions', () => {
    const name = 'AnItemNameThatShouldNeverOverflowItsCard';
    const description = 'DescriptionWithNoSpaces中文😀AndMoreCharacters0123456789';
    render(
      <ItemCard
        item={{ itemName: name, description, itemType: 'other', price: 10, creatorId: 7 }}
        creatorLabel="Creator"
        priceLabel="Price"
        buyLabel="Buy"
      />,
    );
    expect(screen.getByRole('heading', { name }).className).toContain('truncate');
    const detail = screen.getByText(description);
    expect(detail.className).toContain('clamp-two');
    expect(detail.getAttribute('title')).toBe(description);
  });

  it('uses the media URL as the title for shortened post link text', () => {
    const url = 'https://example.com/a/very/long/media/path/file.png';
    render(
      <PostCard
        post={{ displayName: 'Creator', username: 'creator', postContent: 'Body', mediaUrl: url }}
        mediaLabel="Open media"
      />,
    );
    const link = screen.getByRole('link', { name: 'Open media' });
    expect(link.querySelector('.truncate').getAttribute('title')).toBe(url);
  });
});
