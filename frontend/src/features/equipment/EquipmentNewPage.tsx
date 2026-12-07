import { useState } from 'react';
import { CheckCircle2, Printer } from 'lucide-react';
import { Link } from 'react-router';
import { errorMessage } from '@/api/errors';
import { Button, Card, PageHeader } from '@/components/ui';
import { EquipmentForm } from '@/features/equipment/EquipmentForm';
import { QrLabelDialog } from '@/features/equipment/QrLabelDialog';
import { useRefreshingMutation } from '@/hooks/useRefreshingMutation';
import { equipmentService } from '@/services/equipment.service';
import type { EquipmentResponse } from '@/types/api';

// RF03: cadastro (o patrimônio é gerado pelo sistema — RN09); RF04: etiqueta com o QR Code.
export function EquipmentNewPage() {
  const [created, setCreated] = useState<EquipmentResponse | null>(null);
  const [labelOpen, setLabelOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const mutation = useRefreshingMutation({
    mutationFn: equipmentService.create,
    onSuccess: (equipment) => {
      setCreated(equipment);
      setLabelOpen(true);
    },
  });

  const another = () => {
    setCreated(null);
    mutation.reset();
    setFormKey((k) => k + 1);
  };

  return (
    <>
      <PageHeader
        title="Novo Equipamento"
        description="O número de patrimônio e o QR Code são gerados automaticamente ao salvar."
        back={{ to: '/estoque', label: 'Voltar ao estoque' }}
      />
      {created ? (
        <Card className="flex flex-col items-start gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 aria-hidden="true" className="size-8 text-success" />
            <div>
              <p className="text-lg font-bold text-ink">Equipamento cadastrado</p>
              <p className="text-sm text-muted-fg">
                {created.typeDescription} · patrimônio{' '}
                <span className="font-semibold text-ink">{created.patrimonyNumber}</span> ·{' '}
                {created.statusDescription.toLowerCase()}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setLabelOpen(true)} iconLeft={<Printer className="size-4" />}>
              Imprimir etiqueta
            </Button>
            <Link
              to={`/estoque/${encodeURIComponent(created.patrimonyNumber)}`}
              className="inline-flex h-10 items-center rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-field focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Ver equipamento
            </Link>
            <Button variant="ghost" onClick={another}>
              Cadastrar outro
            </Button>
          </div>
          <QrLabelDialog equipment={created} open={labelOpen} onClose={() => setLabelOpen(false)} />
        </Card>
      ) : (
        <Card className="max-w-3xl">
          <EquipmentForm
            key={formKey}
            submitLabel="Cadastrar equipamento"
            loading={mutation.isPending}
            error={mutation.isError ? errorMessage(mutation.error) : null}
            onSubmit={(req) => mutation.mutate(req)}
          />
        </Card>
      )}
    </>
  );
}
