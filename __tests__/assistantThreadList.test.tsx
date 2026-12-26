/** An account with no conversation: the modal's reading says it, and the list says nothing a second time. */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('@/lib/firebase/config', () => ({ auth: { currentUser: null }, db: {} }));

import { AssistantThreadList } from '@/components/assistant/AssistantThreadList';

describe('AssistantThreadList', () => {
  it('draws nothing when there is no conversation', () => {
    const { container } = render(
      <AssistantThreadList threads={[]} loadingThreads={false} hasMoreThreads={false} loadingMoreThreads={false} onLoadMore={() => {}} selectedThreadId={undefined} isStreaming={false} isDeletingId={undefined} onSelect={() => {}} onDelete={() => {}} />,
    );
    expect(container.textContent).toBe('');
  });
});
