import { fireEvent, render, screen } from '@testing-library/react';
import Modal from './Modal';
import { ConfirmDialog, StatusDialog } from './ui';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

describe('Modal', () => {
  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('renders a labelled dialog and closes on Escape', () => {
    const onClose = jest.fn();
    const { unmount } = render(<Modal open onClose={onClose} title="Test title">Body</Modal>);
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
    expect(screen.getByText('Test title')).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on backdrop click but not inner clicks', () => {
    const onClose = jest.fn();
    render(<Modal open onClose={onClose} title="Test title">Body</Modal>);
    const backdrop = document.querySelector('.modal-backdrop');
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalled();
  });

  it('traps Tab focus inside the dialog', () => {
    const { unmount } = render(
      <Modal open onClose={jest.fn()} title="Test title" footer={<><button type="button">First</button><button type="button">Last</button></>}>
        Body
      </Modal>,
    );
    const first = screen.getByLabelText('Close');
    const last = screen.getByText('Last');
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    unmount();
  });

  it('restores focus to the previous element on close', () => {
    const onClose = jest.fn();
    const { rerender, unmount } = render(<button type="button">Trigger</button>);
    screen.getByText('Trigger').focus();
    rerender(<><button type="button">Trigger</button><Modal open={false} onClose={onClose} title="Test title">Body</Modal></>);
    rerender(<><button type="button">Trigger</button><Modal open onClose={onClose} title="Test title">Body</Modal></>);
    expect(document.activeElement).not.toBe(screen.getByText('Trigger'));
    fireEvent.keyDown(document, { key: 'Escape' });
    rerender(<><button type="button">Trigger</button><Modal open={false} onClose={onClose} title="Test title">Body</Modal></>);
    expect(document.activeElement).toBe(screen.getByText('Trigger'));
    unmount();
  });
});

describe('dialog wrappers', () => {
  it('renders confirmation actions', () => {
    const onConfirm = jest.fn();
    render(<ConfirmDialog open onClose={jest.fn()} onConfirm={onConfirm} title="Confirm" message="Sure?" confirmLabel="Yes" />);
    fireEvent.click(screen.getByText('Yes'));
    expect(onConfirm).toHaveBeenCalled();
    expect(screen.getByText('common.cancel')).toBeTruthy();
  });

  it('renders status feedback', () => {
    render(<StatusDialog open onClose={jest.fn()} title="Done" message="Saved" tone="success" />);
    expect(screen.getByText('Saved').getAttribute('role')).toBe('status');
    expect(screen.getByText('common.close')).toBeTruthy();
  });
});
