import { useQueryClient, type UseMutationOptions } from '@tanstack/react-query';
import type { ApiError } from '@/api/errors';
import { useAppMutation } from '@/hooks/useAppMutation';

// Gravação que, ao dar certo, recarrega as consultas abertas. Uma operação costuma mexer em
// várias telas ao mesmo tempo (a devolução altera equipamento, fila, painel e histórico).
export function useRefreshingMutation<TData, TVariables = void>(
  options: UseMutationOptions<TData, ApiError, TVariables>,
) {
  const queryClient = useQueryClient();
  const { onSuccess } = options;
  return useAppMutation<TData, TVariables>({
    ...options,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries();
      return onSuccess?.(...args);
    },
  });
}
