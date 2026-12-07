import {QueryClient} from '@tanstack/react-query';

/** The app's single React Query client (App.tsx provides it; sign-out clears it). */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30 * 1000,
    },
  },
});
