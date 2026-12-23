'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { Toaster } from 'sonner';

const POLL_MS = 60_000;
const MAX_RETRY_DELAY_MS = 60_000;

// Wait before retrying so a rate-limited or waking backend is not hit again at once.
function retryDelay(attempt: number, error: Error) {
  const backoff = 5_000 * 2 ** attempt;
  const requested = error instanceof ApiError ? (error.retryAfterMs ?? 0) : 0;
  return Math.max(backoff, requested);
}

function shouldRetry(failureCount: number, error: Error) {
  if (failureCount >= 2) return false;
  if (error instanceof ApiError) {
    if (error.status < 500 && error.status !== 429) return false;
    // Too long to hold the page in a loading state; show the error instead.
    if ((error.retryAfterMs ?? 0) > MAX_RETRY_DELAY_MS) return false;
  }
  return true;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: shouldRetry,
            retryDelay,
            refetchOnWindowFocus: true,
            // Stop polling after a failure; Try again or refocusing resumes it.
            refetchInterval: (query) => (query.state.status === 'error' ? false : POLL_MS),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  );
}
