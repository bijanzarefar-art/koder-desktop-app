// @vitest-environment jsdom
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LiquidToggle } from '@renderer/components/LiquidToggle';

const RECTS: Record<string, { left: number; width: number }> = {
  root: { left: 0, width: 200 },
  chat: { left: 4, width: 92 },
  code: { left: 96, width: 92 },
};

function mockRects() {
  return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const id = this.getAttribute('data-testid') ?? '';
    const key = id.includes('chat') ? 'chat' : id.includes('code') ? 'code' : 'root';
    const r = RECTS[key] ?? { left: 0, width: 0 };
    return {
      x: r.left,
      y: 0,
      left: r.left,
      top: 0,
      right: r.left + r.width,
      bottom: 32,
      width: r.width,
      height: 32,
      toJSON: () => ({}),
    } as DOMRect;
  });
}

function Harness({ initial, onPick }: { initial: string | null; onPick?: (id: string) => void }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <LiquidToggle
      ariaLabel="Mode"
      testIdPrefix="lt-"
      value={value}
      options={[
        { id: 'chat', label: 'Chat', icon: () => null },
        { id: 'code', label: 'Code', icon: () => null },
      ]}
      onChange={(id) => {
        onPick?.(id);
        setValue(id);
      }}
    />
  );
}

/** Drives requestAnimationFrame synchronously, one 16.7 ms frame per call, so springs settle in the test. */
function driveFrames() {
  let frame = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frame += 1;
    cb(performance.now() + frame * 16.7);
    return frame;
  });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LiquidToggle', () => {
  it('exposes tabs with aria-selected and reports clicks', () => {
    mockRects();
    const onPick = vi.fn();
    render(<Harness initial="chat" onPick={onPick} />);
    const chat = screen.getByTestId('lt-chat');
    const code = screen.getByTestId('lt-code');
    expect(chat).toHaveAttribute('role', 'tab');
    expect(chat).toHaveAttribute('aria-selected', 'true');
    expect(code).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(code);
    expect(onPick).toHaveBeenCalledWith('code');
    expect(code).toHaveAttribute('aria-selected', 'true');
    expect(chat).toHaveAttribute('aria-selected', 'false');
  });

  it('moves the liquid blob to the selected tab and lights only the covered label', () => {
    mockRects();
    driveFrames();
    render(<Harness initial="chat" />);
    const blob = screen.getByTestId('lt-blob');
    expect(blob.style.transform).toContain('translate3d(4px, 0px, 0)');
    expect(screen.getByTestId('lt-chat').style.color).toBe('rgb(255, 255, 255)');
    expect(screen.getByTestId('lt-code').style.color).toBe('');

    fireEvent.click(screen.getByTestId('lt-code'));
    expect(blob.style.transform).toContain('translate3d(96px, 0px, 0)');
    expect(screen.getByTestId('lt-code').style.color).toBe('rgb(255, 255, 255)');
    expect(screen.getByTestId('lt-chat').style.color).toBe('');
  });

  it('hides the liquid layer when nothing is selected', () => {
    mockRects();
    render(<Harness initial={null} />);
    const root = screen.getByTestId('lt-root');
    const liquid = root.querySelector('[data-testid="lt-liquid"]');
    expect(liquid).toHaveClass('opacity-0');
  });
});
