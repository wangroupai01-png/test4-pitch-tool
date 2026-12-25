import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShareButton } from './ShareButton';

vi.mock('framer-motion', async () => {
  const React = await import('react');
  const component = (tag: string) => React.forwardRef((props: any, ref: any) => {
    const clean = { ...props, ref };
    for (const key of ['initial', 'animate', 'exit', 'whileHover', 'whileTap']) delete clean[key];
    return React.createElement(tag, clean);
  });
  return { motion: { div: component('div'), button: component('button') }, AnimatePresence: ({ children }: any) => children };
});

beforeEach(() => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn() } });
  Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function open() {
  render(<ShareButton />);
  fireEvent.click(screen.getByRole('button', { name: '分享' }));
  return screen.findByRole('dialog', { name: '分享给朋友' });
}

describe('share failure and dialog controls', () => {
  it('shows a real failure when both clipboard methods fail', async () => {
    vi.mocked(navigator.clipboard.writeText).mockRejectedValue(new Error('denied'));
    vi.mocked(document.execCommand).mockReturnValue(false);
    await open();
    fireEvent.click(screen.getByRole('button', { name: '复制链接' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('复制失败');
    expect(screen.queryByText('已复制！')).not.toBeInTheDocument();
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('catches fallback exceptions and always removes the temporary textarea', async () => {
    vi.mocked(navigator.clipboard.writeText).mockRejectedValue(new Error('denied'));
    vi.mocked(document.execCommand).mockImplementation(() => { throw new Error('blocked'); });
    await open();
    fireEvent.click(screen.getByRole('button', { name: '复制链接' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('复制失败');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('reports successful copying and confines keyboard focus until Escape closes', async () => {
    vi.mocked(navigator.clipboard.writeText).mockResolvedValue();
    await open();
    const close = screen.getByRole('button', { name: '关闭分享' });
    const copy = screen.getByRole('button', { name: '复制链接' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(copy).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.click(copy);
    expect(await screen.findByText('已复制！')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: '分享' })).toHaveFocus();
  });

  it('does not open a copy modal when native sharing is cancelled', async () => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError')) });
    render(<ShareButton />);
    fireEvent.click(screen.getByRole('button', { name: '分享' }));
    await waitFor(() => expect(navigator.share).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
