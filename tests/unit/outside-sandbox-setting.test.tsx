// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { ProjectSettingsPanel } from '../../src/renderer/src/features/projects/ProjectSettingsPanel';
import type { ProjectRecord } from '../../src/shared/types';

const base: ProjectRecord = {
  id: 'w1',
  name: 'Demo',
  localPath: '/tmp/demo',
  cloudProject: null,
  defaultMode: 'local',
  permissionPolicy: 'ask',
  resourcePreset: 'balanced',
  localOnly: false,
  allowOutsideSandbox: true,
  pinned: false,
  lastOpenedAt: 1,
};

describe('project setting: commands outside the sandbox in chat', () => {
  it('is on by default and turns off with the switch', () => {
    const onUpdate = vi.fn();
    render(
      <I18nProvider initialLocale="en">
        <ProjectSettingsPanel project={base} onUpdate={onUpdate} />
      </I18nProvider>,
    );
    const toggle = screen.getByTestId('outside-sandbox-toggle');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Run commands outside the sandbox in chat')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(onUpdate).toHaveBeenCalledWith({ id: 'w1', allowOutsideSandbox: false });
  });

  it('shows off and turns on for a project that turned it off, in Persian too', () => {
    const onUpdate = vi.fn();
    render(
      <I18nProvider initialLocale="fa">
        <ProjectSettingsPanel project={{ ...base, allowOutsideSandbox: false }} onUpdate={onUpdate} />
      </I18nProvider>,
    );
    const toggle = screen.getByTestId('outside-sandbox-toggle');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(onUpdate).toHaveBeenCalledWith({ id: 'w1', allowOutsideSandbox: true });
  });
});
