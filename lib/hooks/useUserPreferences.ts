'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/queryKeys';
import type { UserPreferences } from '@/lib/services/userPreferencesService';

// Module-level: the React Compiler cannot lower an `import()` written inside a hook.
const loadPreferencesService = () => import('@/lib/services/userPreferencesService');

/**
 * The signed-in user's own preferences document, by THEIR uid — never the owner's of a shared account.
 * `enabled` lets a reader skip the read when nothing on screen depends on it.
 *
 * The service is loaded with `import()`, never statically: it imports `firebase/firestore`, and this hook
 * sits in the Panoramica's static graph.
 */
export function useUserPreferences(userId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.userPreferences.byUser(userId ?? ''),
    queryFn: async () => (await loadPreferencesService()).getUserPreferences(userId as string),
    enabled: !!userId && enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** Hides «Primi passi» for this user on every device; the cache is written on success, never before. */
export function useHidePrimiPassi(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('No signed-in user');
      const { setUserPreferences } = await loadPreferencesService();
      await setUserPreferences(userId, { primiPassiHidden: true });
    },
    onSuccess: () => {
      if (!userId) return;
      queryClient.setQueryData<UserPreferences>(queryKeys.userPreferences.byUser(userId), (previous) => ({
        ...(previous ?? {}),
        primiPassiHidden: true,
      }));
    },
  });
}
