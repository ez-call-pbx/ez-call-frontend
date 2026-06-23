/**
 * ImportStatus — badge animado do status de um import, com polling integrado.
 *
 * Quando o status é `PROCESSING`, o componente fica fazendo polling (2s) do
 * endpoint `/dialer/imports/{id}` e atualiza visualmente sozinho. Quando passa
 * para `COMPLETED`/`FAILED`, o polling para naturalmente (refresh interval=0
 * via `useImportPolling`).
 *
 * Recebe um "valor inicial" via prop (vindo da listagem da lista) para evitar
 * piscar enquanto carrega — mas o `useImportPolling` é a fonte de verdade
 * quando começa a rodar.
 *
 * @module modules/dialer/campaign-detail/import-status
 */

"use client";

import { useImportPolling } from "@/hooks/use-dialer-imports";
import { Loader2, CheckCircle2, XCircle, FileUp, Clock } from "lucide-react";
import type { Import, ImportStatus as TImportStatus } from "@/types/dialer";

interface ImportStatusProps {
  /** Import inicial (vindo da listagem). Polling acompanha pelo id. */
  importItem: Import;
}

const STATUS_META: Record<
  TImportStatus,
  {
    label: string;
    icon: typeof Loader2;
    classes: string;
    iconClasses?: string;
    /** se true, o ícone roda (animação) */
    spin?: boolean;
  }
> = {
  UPLOADED: {
    label: "Aguardando mapeamento",
    icon: FileUp,
    classes:
      "bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400",
  },
  MAPPED: {
    label: "Mapeado",
    icon: FileUp,
    classes:
      "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  },
  QUEUED: {
    label: "Na fila",
    icon: Clock,
    classes:
      "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  },
  PROCESSING: {
    label: "Processando",
    icon: Loader2,
    classes:
      "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
    spin: true,
  },
  COMPLETED: {
    label: "Concluído",
    icon: CheckCircle2,
    classes:
      "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  },
  FAILED: {
    label: "Falhou",
    icon: XCircle,
    classes:
      "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  },
};

export function ImportStatus({ importItem }: ImportStatusProps) {
  // Polling só fica ativo enquanto status === 'PROCESSING' (refreshInterval
  // dinâmico já cuida disso no hook).
  const { importData } = useImportPolling(
    importItem.status === "PROCESSING" ? importItem.id : null,
  );

  const current = importData ?? importItem;
  const meta = STATUS_META[current.status];
  const Icon = meta.icon;

  // Quando processando, mostra contagem progressiva
  const progress =
    current.status === "PROCESSING"
      ? ` (${current.processed_rows}/${current.total_rows})`
      : current.status === "COMPLETED"
        ? ` (${current.valid_rows}/${current.total_rows} válidas)`
        : "";

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.classes}`}
    >
      <Icon
        size={12}
        className={meta.spin ? "animate-spin" : undefined}
      />
      <span>
        {meta.label}
        {progress}
      </span>
    </span>
  );
}
