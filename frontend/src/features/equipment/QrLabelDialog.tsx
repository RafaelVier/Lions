import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { config } from '@/api/config';
import { Alert, Button, ErrorState, LoadingState, Modal } from '@/components/ui';
import { saveFile } from '@/lib/files';
import { equipmentService } from '@/services/equipment.service';
import type { EquipmentResponse } from '@/types/api';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Imprime só a etiqueta (num iframe oculto), sem o resto da página.
function printLabel(imageUrl: string, equipment: EquipmentResponse) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(`<!doctype html><html><head><title>Etiqueta ${escapeHtml(equipment.patrimonyNumber)}</title>
<style>body{font-family:sans-serif;text-align:center;margin:24px}img{width:220px;height:220px}
p{margin:4px 0}.p{font-size:20px;font-weight:700}</style></head><body>
<img src="${imageUrl}" alt="" /><p class="p">${escapeHtml(equipment.patrimonyNumber)}</p>
<p>${escapeHtml(equipment.typeDescription)}</p><p>Lions Clube Medianeira — Banco Ortopédico</p>
</body></html>`);
  doc.close();
  const image = doc.querySelector('img');
  const run = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  };
  if (image && !image.complete) image.addEventListener('load', run, { once: true });
  else run();
}

// RF04/RN10: QR Code com o número de patrimônio, para imprimir e colar no item.
export function QrLabelDialog({
  equipment,
  open,
  onClose,
}: {
  equipment: EquipmentResponse;
  open: boolean;
  onClose(): void;
}) {
  const query = useQuery({
    queryKey: ['equipment', equipment.id, 'qrcode'],
    queryFn: () => equipmentService.qrCode(equipment.id, 300),
    enabled: open,
    staleTime: Infinity,
  });
  const url = useMemo(
    () =>
      query.data && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(query.data.blob)
        : null,
    [query.data],
  );
  // libera o endereço temporário da imagem quando ela muda ou a janela sai da tela
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Etiqueta ${equipment.patrimonyNumber}`}
      description="Imprima e cole no equipamento: a leitura do QR abre este cadastro."
      size="sm"
      footer={
        <>
          <Button
            variant="secondary"
            disabled={!query.data}
            onClick={() => query.data && saveFile(query.data)}
            iconLeft={<Download className="size-4" />}
          >
            Baixar
          </Button>
          <Button
            disabled={!url}
            onClick={() => url && printLabel(url, equipment)}
            iconLeft={<Printer className="size-4" />}
          >
            Imprimir
          </Button>
        </>
      }
    >
      {query.isPending && <LoadingState label="Gerando QR Code…" />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {url && (
        <div className="flex flex-col items-center gap-2">
          <img
            src={url}
            alt={`QR Code do patrimônio ${equipment.patrimonyNumber}`}
            className="size-52 rounded-lg border border-line bg-white p-2"
          />
          <p className="text-lg font-bold text-ink">{equipment.patrimonyNumber}</p>
          <p className="text-sm text-muted-fg">{equipment.typeDescription}</p>
        </div>
      )}
      {config.useMocks && query.data && (
        <div className="mt-3">
          <Alert tone="info">
            No modo demonstração o desenho é ilustrativo; o QR real vem do backend.
          </Alert>
        </div>
      )}
    </Modal>
  );
}
