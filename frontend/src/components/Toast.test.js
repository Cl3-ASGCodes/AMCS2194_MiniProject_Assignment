import { useRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToast } from './Toast';

function NotifyButtons() {
  const { notify } = useToast();
  return (
    <>
      <button type="button" onClick={() => notify('Saved', 'success')}>notify string</button>
      <button type="button" onClick={() => notify(<strong>Node saved</strong>, 'error')}>notify node</button>
      <button type="button" onClick={() => notify('Default tone')}>notify default</button>
    </>
  );
}

function DismissButtons() {
  const { notify, dismiss } = useToast();
  const idRef = useRef(null);
  return (
    <>
      <button type="button" onClick={() => { idRef.current = notify('Removable'); }}>add</button>
      <button type="button" onClick={() => dismiss(idRef.current)}>remove</button>
    </>
  );
}

describe('ToastProvider', () => {
  it('renders notifications in an accessible live region', () => {
    const { container } = render(<ToastProvider><NotifyButtons /></ToastProvider>);
    const stack = container.querySelector('.toast-stack');
    expect(stack.getAttribute('aria-live')).toBe('polite');

    fireEvent.click(screen.getByText('notify string'));
    expect(screen.getByText('Saved').closest('.toast').className).toContain('success');

    fireEvent.click(screen.getByText('notify node'));
    expect(screen.getByText('Node saved')).toBeTruthy();
    expect(screen.getByText('Node saved').closest('.toast').className).toContain('error');

    fireEvent.click(screen.getByText('notify default'));
    expect(screen.getByText('Default tone').closest('.toast').className).toContain('success');
  });

  it('dismisses a toast by id returned from notify', () => {
    render(<ToastProvider><DismissButtons /></ToastProvider>);
    fireEvent.click(screen.getByText('add'));
    expect(screen.getByText('Removable')).toBeTruthy();

    fireEvent.click(screen.getByText('remove'));
    expect(screen.queryByText('Removable')).toBeNull();
  });
});
