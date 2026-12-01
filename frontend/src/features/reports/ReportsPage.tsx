import { useState } from 'react';
import {
  Boxes,
  FileSpreadsheet,
  FileText,
  HandHeart,
  Repeat,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { Alert, Button, Card, PageHeader, SelectField, TextField } from '@/components/ui';
import { usePermissions } from '@/features/auth/usePermissions';
import { useFileAction } from '@/hooks/useFileAction';
import { saveFile } from '@/lib/files';
import { reportService } from '@/services/dashboard.service';
import type { EquipmentType, ReportFormat, ReportType } from '@/types/api';
import { EQUIPMENT_TYPES, EQUIPMENT_TYPE_LABEL } from '@/types/api';

const REPORTS: {
  type: ReportType;
  title: string;
  description: string;
  icon: LucideIcon;
  periodic: boolean;
}[] = [
  {
    type: 'INVENTARIO',
    title: 'Inventário de equipamentos',
    description: 'Todos os itens com tipo, condição, situação, última manutenção e ciclos de uso.',
    icon: Boxes,
    periodic: false,
  },
  {
    type: 'EMPRESTIMOS',
    title: 'Fluxo de empréstimos',
    description: 'Retiradas no período com beneficiário, datas, devolução, situação e renovações.',
    icon: Repeat,
    periodic: true,
  },
  {
    type: 'ASSISTIDOS',
    title: 'Perfil dos assistidos',
    description: 'Beneficiários com cidade, situação e quantidade de empréstimos.',
    icon: HandHeart,
    periodic: false,
  },
  {
    type: 'MANUTENCOES',
    title: 'Manutenções',
    description: 'Entradas no período com tipo, responsável técnico, situação e custo total.',
    icon: Wrench,
    periodic: true,
  },
];

// RF11: relatórios em PDF e CSV (abre no Excel). Toda exportação é auditada (RN44).
export function ReportsPage() {
  const { isViewer } = usePermissions();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [equipmentType, setEquipmentType] = useState<EquipmentType | ''>('');
  const [running, setRunning] = useState<string | null>(null);
  const files = useFileAction();
  const periodError =
    start && end && start > end ? 'A data inicial deve ser anterior à final.' : undefined;

  const download = (type: ReportType, format: ReportFormat) => {
    if (periodError) return;
    setRunning(`${type}-${format}`);
    void files
      .run(
        () =>
          reportService.download({
            type,
            format,
            start: start || undefined,
            end: end || undefined,
            equipmentType: equipmentType || undefined,
          }),
        saveFile,
      )
      .finally(() => setRunning(null));
  };

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="Gere e exporte relatórios do banco ortopédico em PDF ou CSV."
      />
      <div className="flex flex-col gap-6">
        <Card className="flex flex-col gap-4">
          <h2 className="font-semibold text-ink">Filtros</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              label="De"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              error={periodError}
            />
            <TextField
              label="Até"
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
            <SelectField
              label="Tipo de equipamento"
              value={equipmentType}
              placeholder="Todos"
              onChange={(e) => setEquipmentType(e.target.value as EquipmentType | '')}
              options={EQUIPMENT_TYPES.map((t) => ({ value: t, label: EQUIPMENT_TYPE_LABEL[t] }))}
            />
          </div>
          <p className="text-xs text-muted-fg">
            Sem período, os relatórios de empréstimos e manutenções usam os últimos 30 dias.
          </p>
          {isViewer && (
            <Alert tone="info">
              No perfil Consulta, nome, CPF, endereço e telefone saem mascarados (LGPD).
            </Alert>
          )}
        </Card>

        {files.error && <Alert tone="danger">{files.error}</Alert>}

        <div className="grid gap-4 md:grid-cols-2">
          {REPORTS.map((r) => (
            <Card key={r.type} className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                >
                  <r.icon className="size-5" />
                </span>
                <div>
                  <h2 className="font-bold text-ink">{r.title}</h2>
                  <p className="text-sm text-muted-fg">{r.description}</p>
                  {r.periodic && (
                    <p className="mt-1 text-xs text-muted-fg">Usa o período escolhido.</p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => download(r.type, 'PDF')}
                  loading={running === `${r.type}-PDF`}
                  disabled={running !== null && running !== `${r.type}-PDF`}
                  iconLeft={<FileText className="size-4" />}
                  aria-label={`Baixar ${r.title} em PDF`}
                >
                  PDF
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => download(r.type, 'CSV')}
                  loading={running === `${r.type}-CSV`}
                  disabled={running !== null && running !== `${r.type}-CSV`}
                  iconLeft={<FileSpreadsheet className="size-4" />}
                  aria-label={`Baixar ${r.title} em CSV`}
                >
                  CSV (Excel)
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </>
  );
}
