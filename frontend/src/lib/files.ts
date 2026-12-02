import type { DownloadedFile } from '@/types/api';

// Tempo para o navegador terminar de usar o endereço temporário antes de liberá-lo.
const REVOKE_AFTER_MS = 60_000;

function temporaryUrl(file: DownloadedFile): string {
  const url = URL.createObjectURL(file.blob);
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  return url;
}

// Baixa o arquivo com o nome que veio do servidor (relatórios, termo).
export function saveFile(file: DownloadedFile): void {
  const link = document.createElement('a');
  link.href = temporaryUrl(file);
  link.download = file.fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

// Abre em outra aba (PDF do termo para imprimir); com pop-up bloqueado, baixa o arquivo.
export function openFile(file: DownloadedFile): void {
  const opened = window.open(temporaryUrl(file), '_blank');
  if (!opened) saveFile(file);
}

// Endereço para <img> (QR Code); quem chama libera com URL.revokeObjectURL ao desmontar.
export function imageUrl(file: DownloadedFile): string {
  return URL.createObjectURL(file.blob);
}
