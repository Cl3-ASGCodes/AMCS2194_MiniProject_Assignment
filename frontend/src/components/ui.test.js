import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ArrowSubmit, ClearControl } from './InlineSearch';
import {
  ChipFilter, DashboardShell, DataTable, EmptyState, EntityForm, FilterLink, FilterPagedGrid, FilterPagedTable, FilterRail, FormNotice, KpiCard, LockedContent, MiniBar,
  PagedCollection, SectionPanel, SettingsCard, Skeleton, StatusLine, TierCard, formatDate, formatMoney, formatNumber,
  formatPercent, ItemCard, LimitedText, PostCard, ReceiptCard, StatusBadge, itemTypeLabel, pagedMeta, pagedRows, translatedLabel,
} from './ui';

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
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ItemCard
          item={{ itemName: name, description, itemType: 'other', price: 10, creatorId: 7 }}
          creatorLabel="Creator"
          priceLabel="Price"
          buyLabel="Buy"
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name }).className).toContain('truncate');
    const detail = screen.getByText(description);
    expect(detail.className).toContain('clamp-two');
    expect(detail.getAttribute('title')).toBe(description);
  });

  it('renders item mediaUrl as poster imagery', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ItemCard
          item={{ itemName: 'Poster Art', description: 'Print', itemType: 'other', price: 10, mediaUrl: 'https://example.test/poster.png' }}
          creatorLabel="Creator"
          priceLabel="Price"
          buyLabel="Buy"
        />
      </MemoryRouter>,
    );
    const image = screen.getByRole('img', { name: 'Poster Art' });
    expect(image.getAttribute('src')).toBe('https://example.test/poster.png');
    expect(image.closest('.media-frame').className).toContain('media-frame--poster');
  });

  it('uses the media URL as the title for shortened non-image link text', () => {
    const url = 'https://example.com/a/very/long/media/path/file.pdf';
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PostCard
          post={{ displayName: 'Creator', username: 'creator', postContent: 'Body', mediaUrl: url }}
          mediaLabel="Open media"
        />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Open media' });
    expect(link.querySelector('.truncate').getAttribute('title')).toBe(url);
  });

  it('renders image media inline with lazy loading and alt text', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PostCard
          post={{ displayName: 'Creator', mediaUrl: 'https://example.com/art.jpeg?size=large', mediaType: 'image/jpeg' }}
          mediaAlt="Cover art"
        />
      </MemoryRouter>,
    );
    const image = screen.getByRole('img', { name: 'Cover art' });
    expect(image.className).toContain('post-media-image');
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.getAttribute('src')).toBe('https://example.com/art.jpeg?size=large');
    expect(screen.queryByRole('link', { name: 'Open media' })).toBeNull();
  });

  it('supports rich content with hashtags and a translation slot', () => {
    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PostCard
          post={{ displayName: 'Creator' }}
          content={<span className="hashtag">#art</span>}
          translation={<span>Translated body</span>}
        />
      </MemoryRouter>,
    );
    expect(container.querySelector('.post-content .hashtag').textContent).toBe('#art');
    expect(container.querySelector('.post-translation').textContent).toBe('Translated body');
    expect(screen.queryByText('#art')).toBeTruthy();
  });

  it('renders a locked teaser with unlock action and detail link', () => {
    const onAction = jest.fn();
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <LockedContent
          eyebrow="Members"
          title="Secret art"
          excerpt="Teaser"
          actionLabel="Unlock"
          onAction={onAction}
          viewLabel="View post"
          detailTo="/posts/9"
        />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('social.lockedTeaser')).toBeTruthy();
    expect(screen.getByText('Secret art')).toBeTruthy();
    expect(screen.getByText('Teaser')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(onAction).toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'View post' }).getAttribute('href')).toBe('/posts/9');
  });

  it('uses locked teaser link and fallback labels when no action handler is supplied', () => {
    const { unmount } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <LockedContent actionLabel="See tiers" actionTo="/tiers" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'See tiers' }).getAttribute('href')).toBe('/tiers');
    unmount();
    render(<LockedContent fallbackLabel="Subscription required" />);
    expect(screen.getByText('Subscription required')).toBeTruthy();
  });

  it('renders tier previews with tier currency and no actions', () => {
    render(
      <TierCard
        tier={{ tierName: 'Gold', price: 5, currency: 'USD', benefits: 'Perks' }}
        cycleLabel="Monthly"
        benefitsLabel="Benefits"
        preview
        previewLabel="Draft"
      />,
    );
    const card = screen.getByText('Gold').closest('article');
    expect(card.className).toContain('tier-preview');
    expect(screen.getByText('Draft')).toBeTruthy();
    expect(screen.getByText(formatMoney(5, 'USD', 'en'))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('re-exports shared skeleton and empty-state primitives', () => {
    const skeleton = render(<Skeleton count={2} />);
    expect(skeleton.container.querySelectorAll('.skeleton').length).toBe(2);
    const empty = render(<EmptyState text="nothing" />);
    expect(empty.getByText('nothing')).toBeTruthy();
    expect(empty.container.querySelector('.empty-art')).toBeTruthy();
  });

  it('formats numbers, percentages and translated fallbacks', () => {
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5');
    expect(formatNumber('bad', 'en')).toBe('0');
    expect(formatPercent(7.43)).toBe('7.43%');
    expect(translatedLabel((key) => key, 'missing.key', 'Fallback')).toBe('Fallback');
    expect(translatedLabel((key) => (key === 'known.key' ? 'Known' : key), 'known.key', 'Fallback')).toBe('Known');
  });

  it('returns safe item type labels for missing and unknown values', () => {
    const keyOnly = (key) => key;
    expect(itemTypeLabel(keyOnly, 'skin')).toBe('skin');
    expect(itemTypeLabel(keyOnly, undefined)).toBe('other');
    expect(itemTypeLabel(keyOnly, null)).toBe('other');
    expect(itemTypeLabel(keyOnly, 'digital')).toBe('digital');
    expect(itemTypeLabel((key) => (key === 'items.commission' ? 'Commission' : key), 'commission')).toBe('Commission');
    expect(itemTypeLabel(() => undefined, undefined)).toBe('other');
  });

  it('renders dashboard-style primitives from the shared module', () => {
    const { container } = render(
      <SectionPanel title="Panel title" actions={<button type="button">Action</button>}>
        <KpiCard label="Count" value={12} hint="info" tone="info" />
        <MiniBar value={5} max={10} label="50%" ariaLabel="Half" />
        <DataTable
          ariaLabel="Rows"
          rowKey="id"
          columns={[
            { key: 'id', label: 'ID' },
            { key: 'name', label: 'Name', render: (row) => <LimitedText>{row.name}</LimitedText> },
          ]}
          rows={[{ id: 1, name: 'First' }]}
        />
      </SectionPanel>,
    );

    expect(screen.getByRole('heading', { name: 'Panel title' }).tagName).toBe('H2');
    expect(screen.getByText('Count')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Half' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Rows' })).toBeTruthy();
    expect(screen.getByText('First')).toBeTruthy();
    expect(container.querySelector('.mini-bar > span').style.width).toBe('50%');
  });

  it('renders icon-only inline controls with accessible labels and expected types', () => {
    const onClear = jest.fn();
    const { container } = render(
      <>
        <form><ArrowSubmit label="Apply" /></form>
        <ClearControl label="Reset" onClick={onClear} />
      </>,
    );

    const apply = screen.getByRole('button', { name: 'Apply' });
    expect(apply.getAttribute('type')).toBe('submit');
    expect(apply.className).toContain('inline-search-apply');
    expect(apply.querySelector('svg')).toBeTruthy();

    const clear = screen.getByRole('button', { name: 'Reset' });
    expect(clear.getAttribute('type')).toBe('button');
    expect(clear.className).toContain('inline-search-clear');
    expect(clear.querySelector('svg')).toBeTruthy();
    fireEvent.click(clear);
    expect(onClear).toHaveBeenCalled();
    expect(container.querySelectorAll('button').length).toBe(2);
  });

  it('renders active filter links with page state', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <FilterLink to="/items?type=skin" active>Skin</FilterLink>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Skin' });
    expect(link.className).toContain('chip');
    expect(link.className).toContain('active');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(link.getAttribute('href')).toBe('/items?type=skin');
  });

  it('renders filter rails with grouped links and custom nodes', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <FilterRail
          title="Filters"
          description="Narrow results"
          label="Browse filters"
          groups={[
            {
              label: 'Type',
              items: [
                { key: 'all', to: '/items', label: 'All', active: true },
                { key: 'skin', to: '/items?type=skin', label: 'Skin' },
              ],
            },
            { key: 'custom', node: <button type="button">Reset</button> },
          ]}
        >
          <p>Extra</p>
        </FilterRail>
      </MemoryRouter>,
    );

    expect(screen.getByRole('complementary', { name: 'Browse filters' }).className).toContain('filter-rail');
    expect(screen.getByRole('heading', { name: 'Filters' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Type' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Type' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Skin' }).getAttribute('href')).toBe('/items?type=skin');
    expect(screen.getByRole('button', { name: 'Reset' })).toBeTruthy();
    expect(screen.getByText('Extra')).toBeTruthy();
  });

  it('composes filterable grid pages from existing slots', () => {
    const { container } = render(
      <FilterPagedGrid
        header={<h1>Items</h1>}
        rail={<aside>Rail</aside>}
        filters={<div>Filters</div>}
        state={<div>State</div>}
        pagination={<nav>Pages</nav>}
        className="marketplace-layout"
        mainClassName="marketplace-main"
        filtersClassName="marketplace-filters"
      >
        <div>Extra</div>
      </FilterPagedGrid>,
    );

    expect(screen.getByRole('heading', { name: 'Items' })).toBeTruthy();
    expect(screen.getByText('Rail')).toBeTruthy();
    expect(screen.getByText('Filters')).toBeTruthy();
    expect(screen.getByText('State')).toBeTruthy();
    expect(screen.getByText('Pages')).toBeTruthy();
    expect(screen.getByText('Extra')).toBeTruthy();
    expect(container.querySelector('.ui-browse-layout').className).toContain('marketplace-layout');
    expect(container.querySelector('.browse-main').className).toContain('marketplace-main');
    expect(container.querySelector('.browse-filters').className).toContain('marketplace-filters');
  });

  it('composes filterable table pages with an optional form slot', () => {
    const { container } = render(
      <FilterPagedTable
        header={<h1>Users</h1>}
        filters={<div>Search</div>}
        form={<form aria-label="Edit user" />}
        state={<div>Rows</div>}
        pagination={<nav>Pages</nav>}
        className="managed-layout"
      />,
    );

    expect(screen.getByRole('heading', { name: 'Users' })).toBeTruthy();
    expect(screen.getByText('Search')).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Edit user' })).toBeTruthy();
    expect(screen.getByText('Rows')).toBeTruthy();
    expect(screen.getByText('Pages')).toBeTruthy();
    expect(container.querySelector('.ui-managed-layout')).toBeTruthy();
  });

  it('composes simple paged collections and dashboard sections', () => {
    const { container } = render(
      <>
        <PagedCollection header={<h1>Purchases</h1>} state={<div>Receipts</div>} pagination={<nav>Pages</nav>} className="receipt-grid-page" />
        <DashboardShell
          header={<h1>Dashboard</h1>}
          controls={<div>Controls</div>}
          alerts={<div>Alerts</div>}
          kpis={<div>KPIs</div>}
          sections={<div>Sections</div>}
          className="dashboard-grid-extra"
        />
      </>,
    );

    ['Purchases', 'Receipts', 'Pages', 'Dashboard', 'Controls', 'Alerts', 'KPIs', 'Sections'].forEach((label) => {
      expect(screen.getByText(label)).toBeTruthy();
    });
    expect(container.querySelector('.ui-collection-layout').className).toContain('receipt-grid-page');
    expect(container.querySelector('.dashboard-grid').className).toContain('dashboard-grid-extra');
  });

  it('renders entity forms, settings cards, and status lines', () => {
    const onSubmit = jest.fn();
    const { container } = render(
      <>
        <EntityForm title="New tier" description="Create a tier" error="Required" busy actions={<button type="submit">Save</button>} onSubmit={onSubmit}>
          <input aria-label="Tier name" />
        </EntityForm>
        <SettingsCard as="section" title="Account" description="Account details">
          <p>Body</p>
        </SettingsCard>
        <StatusLine><span>Active</span></StatusLine>
      </>,
    );

    const form = container.querySelector('form.entity-form');
    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.getByText('Create a tier')).toBeTruthy();
    fireEvent.submit(form);
    expect(onSubmit).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Account' })).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
    expect(container.querySelector('.status-line').textContent).toContain('Active');
  });

  it('renders form notices and normalizes paged results', () => {
    const { container } = render(<FormNotice error="Invalid" message="Saved" />);
    expect(container.querySelectorAll('.alert.error')).toHaveLength(1);
    expect(container.querySelectorAll('.alert.success')).toHaveLength(1);
    expect(pagedRows([{ id: 1 }])).toEqual([{ id: 1 }]);
    expect(pagedRows({ data: [{ id: 2 }] })).toEqual([{ id: 2 }]);
    expect(pagedRows(null)).toEqual([]);
    expect(pagedMeta({ meta: { page: 2 }, data: { meta: { page: 3 } } })).toEqual({ page: 2 });
    expect(pagedMeta({ data: { meta: { page: 3 } } })).toEqual({ page: 3 });
  });
});
