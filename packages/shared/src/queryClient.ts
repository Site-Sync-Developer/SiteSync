import { QueryClient } from '@tanstack/react-query';

/**
 * Shared cache defaults: show the last result immediately and revalidate
 * after 30s, without refetching on every window focus or retry storm.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });
}
