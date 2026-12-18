// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../../src/renderer/src/components/ConfirmDialog';

afterEach(cleanup);

describe('ConfirmDialog', () => {
  const show = (open = true) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog open={open} title="Remove?" body="Files stay." confirmLabel="Remove" cancelLabel="Keep" onConfirm={onConfirm} onCancel={onCancel} />);
    return { onConfirm, onCancel };
  };
  it('does nothing until an answer is given', () => {
    const { onConfirm, onCancel } = show();
    expect(screen.getByText('Files stay.')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });
  it('confirms only on the confirm button; Keep and Escape mean no', () => {
    const a = show();
    fireEvent.click(screen.getByTestId('confirm-ok-btn'));
    expect(a.onConfirm).toHaveBeenCalledTimes(1);
    cleanup();
    const b = show();
    fireEvent.click(screen.getByTestId('confirm-cancel-btn'));
    expect(b.onCancel).toHaveBeenCalledTimes(1);
    expect(b.onConfirm).not.toHaveBeenCalled();
    cleanup();
    const c = show();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(c.onCancel).toHaveBeenCalled();
    expect(c.onConfirm).not.toHaveBeenCalled();
  });
  it('shows nothing when closed', () => {
    show(false);
    expect(screen.queryByText('Files stay.')).toBeNull();
  });
});
