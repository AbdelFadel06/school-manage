import { useQuery } from '@tanstack/react-query';
import { dashboardSummarySchema } from '@ecole/shared';
import { api } from '@/lib/api-client';

export function useDashboardSummary(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['dashboard', 'summary'],
    queryFn: () => api('/dashboard/summary', { schema: dashboardSummarySchema }),
  });
}
