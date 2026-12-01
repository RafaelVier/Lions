import { useCallback, useState } from 'react';
import { errorMessage } from '@/api/errors';
import type { DownloadedFile } from '@/types/api';

// Baixa um arquivo da API (não é gravação, por isso fica fora do useAppMutation) e o entrega
// para abrir ou salvar, guardando o estado de carregamento e o erro para a tela.
export function useFileAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (load: () => Promise<DownloadedFile>, use: (file: DownloadedFile) => void) => {
      setPending(true);
      setError(null);
      try {
        use(await load());
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setPending(false);
      }
    },
    [],
  );

  return { run, pending, error };
}
