// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/renderer/src/App';

describe('Theme, Chat/Code Switcher & RTL/BiDi App Shell', () => {
  it('defaults to English LTR + Light Mode and toggles cleanly to Night Mode and Persian RTL', () => {
    render(<App />);
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Theme and language live in Settings > General, not on the first page
    expect(screen.queryByTestId('theme-dark-btn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('open-settings-btn'));

    // Toggle Night Mode
    fireEvent.click(screen.getByTestId('theme-dark-btn'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Toggle Persian RTL
    fireEvent.click(screen.getByTestId('locale-fa-btn'));
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('fa');
  });

  it('renders BiDi inline tokens with <bdi dir="ltr"> and shows no command hint in the empty chat', () => {
    const { container } = render(<App initialLocale="fa" />);
    const bdiTokens = container.querySelectorAll('bdi[dir="ltr"]');
    expect(bdiTokens.length).toBeGreaterThanOrEqual(1);

    // technical blocks (cron, paths, diffs) are locked to LTR in their own tests (schedules-ui, chat-code-ui);
    // the empty chat no longer shows the old command hint
    expect(container.textContent).not.toContain('--output-format stream-json');
  });

  it('switches between distinct Chat and Code spaces via the top switcher and navigates all 6 modules (Connectors and Skills inside Settings)', () => {
    render(<App initialLocale="en" />);

    // Top Chat | Code switcher
    fireEvent.click(screen.getByTestId('mode-switch-code'));
    expect(screen.getByTestId('open-folder-btn')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('mode-switch-chat'));
    expect(screen.queryByTestId('open-folder-btn')).not.toBeInTheDocument();

    // Bottom-anchored account card opens AuthModal
    expect(screen.getByTestId('auth-status-btn')).toBeInTheDocument();

    // Chat | Code is chosen in one place only (the top switcher), never duplicated in the sidebar
    expect(screen.queryByTestId('nav-chat')).not.toBeInTheDocument();
    expect(screen.queryByTestId('nav-code')).not.toBeInTheDocument();
    for (const mod of ['chat', 'code'] as const) {
      fireEvent.click(screen.getByTestId(`mode-switch-${mod}`));
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    }
    for (const mod of ['flows', 'schedules'] as const) {
      fireEvent.click(screen.getByTestId(`nav-${mod}`));
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    }

    // Connectors / Skills are Settings sections
    fireEvent.click(screen.getByTestId('open-settings-btn'));
    for (const section of ['general', 'chat', 'projects', 'connectors', 'skills', 'account'] as const) {
      fireEvent.click(screen.getByTestId(`settings-nav-${section}`));
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
    }
    fireEvent.click(screen.getByTestId('settings-back-btn'));
    expect(screen.queryByTestId('settings-view')).not.toBeInTheDocument();
  });
});
