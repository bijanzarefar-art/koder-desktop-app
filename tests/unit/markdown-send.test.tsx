// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownMessage } from '../../src/renderer/src/components/MarkdownMessage';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';

afterEach(cleanup);
const text = 'Run this:\n```bash\nnpm test\n```\nand this:\n```bash\nnpm run build\n```';
const view = (send?: (t: string) => void) => (
  <I18nProvider initialLocale="en">
    <MarkdownMessage text={text} onSendToTerminal={send} />
  </I18nProvider>
);

describe('Send to terminal on code blocks', () => {
  it('sends the code of the block that was clicked', () => {
    const send = vi.fn();
    render(view(send));
    const buttons = screen.getAllByTestId('send-to-terminal-btn');
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]!);
    expect(send).toHaveBeenCalledWith('npm run build');
  });
  it('shows no such button when there is no terminal to send to (Chat mode)', () => {
    render(view());
    expect(screen.queryByTestId('send-to-terminal-btn')).toBeNull();
  });
});
