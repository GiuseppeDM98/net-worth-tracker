import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { clearUnanswered, markUnanswered } from '@/lib/query/unansweredRereads';
import { isUnansweredRead } from '@/lib/services/readList';

/**
 * A reread nobody answered leaves the page on what it already holds (restored from the browser, or read
 * earlier in the visit) instead of failing: the failure would take good figures off the screen. With nothing
 * held, and on any other error, the read fails as it did.
 *
 * To the query the answer is a success of this instant; put back a tick later, what is held keeps the date it was
 * read on and stays due, so the next page that opens on it asks again. The
 * header says it meanwhile (`unansweredRereads.ts`).
 *
 * With a list in hand the read asks for the server's answer alone (`answeredOnly`): the SDK's own copy, taken
 * for an answer, would pass for the list of this instant. It can be newer by a save of this browser: the header dates what is shown.
 */
export async function keepHeldList<T>({ client, queryKey }: { client: QueryClient; queryKey: QueryKey }, read: (options: { answeredOnly: boolean }) => Promise<T>): Promise<T> {
  try {
    const answer = await read({ answeredOnly: client.getQueryData(queryKey) !== undefined });
    clearUnanswered(client.getQueryData(queryKey));
    return answer;
  } catch (error) {
    const held = client.getQueryState<T>(queryKey);
    if (held?.data === undefined || !isUnansweredRead(error)) throw error;
    const { data, dataUpdatedAt } = held;
    markUnanswered(data, dataUpdatedAt);
    setTimeout(() => {
      if (client.getQueryData(queryKey) !== data) return;
      client.setQueryData(queryKey, data, { updatedAt: dataUpdatedAt });
      void client.invalidateQueries({ queryKey, exact: true, refetchType: 'none' });
    }, 0);
    return data;
  }
}
