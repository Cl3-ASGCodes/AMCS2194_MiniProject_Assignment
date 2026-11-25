import { fireEvent, render, screen } from '@testing-library/react';
import FormPartial from './ui/FormPartial';

describe('FormPartial', () => {
  it('renders only an invoker by default', () => {
    const onInvoke = jest.fn();
    render(<FormPartial invokerLabel="Open" onInvoke={onInvoke}>Body</FormPartial>);
    expect(screen.getByRole('button', { name: 'Open' })).toBeTruthy();
    expect(screen.queryByText('Body')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onInvoke).toHaveBeenCalledTimes(1);
  });

  it('opens popup content in a dialog', () => {
    render(<FormPartial mode="popup" title="Popup" invokerLabel="Open" closeLabel="Close">Body</FormPartial>);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
  });

  it('expands and collapses panel content', () => {
    render(<FormPartial mode="panel" title="Panel" invokerLabel="Open">Body</FormPartial>);
    const invoker = screen.getByRole('button', { name: 'Open' });
    expect(invoker.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(invoker);
    expect(screen.getByText('Body')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open' }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.queryByText('Body')).toBeNull();
  });

  it('supports controlled popups without an invoker', () => {
    const onOpenChange = jest.fn();
    render(<FormPartial mode="popup" open hideInvoker title="Popup" closeLabel="Close" onOpenChange={onOpenChange}>Body</FormPartial>);
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
