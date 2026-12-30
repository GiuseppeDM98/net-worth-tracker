/**
 * When what can wait is run (lib/utils/whenIdle.ts). Mutation that turns it red: run the task at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { whenIdle } from '@/lib/utils/whenIdle';

const task = vi.fn();

beforeEach(() => {
  task.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('whenIdle', () => {
  it('should run from the browser’s idle callback, within four seconds', () => {
    const request = vi.fn<(run: () => void, options: { timeout: number }) => number>(() => 7);
    vi.stubGlobal('requestIdleCallback', request);
    whenIdle(task);
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.any(Function), { timeout: 4000 });
    expect(task).not.toHaveBeenCalled();

    request.mock.calls[0][0]();
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('should cancel the idle callback it asked for', () => {
    const cancel = vi.fn();
    vi.stubGlobal('requestIdleCallback', () => 7);
    vi.stubGlobal('cancelIdleCallback', cancel);
    whenIdle(task)();

    expect(cancel).toHaveBeenCalledExactlyOnceWith(7);
  });

  it('should run after 1500 ms, and not before, where there is no idle callback', () => {
    whenIdle(task);
    vi.advanceTimersByTime(1499);
    expect(task).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('should not run once cancelled', () => {
    whenIdle(task)();
    vi.advanceTimersByTime(5000);
    expect(task).not.toHaveBeenCalled();
  });
});
