/**
 * QueueOptionsSheet
 *
 * FilterDrawer de opções do painel de Filas. Espelha o padrão do
 * AgentOptionsSheet: state pendente commitado via "Aplicar", botão "Limpar
 * Filtros" no rodapé, trigger button próprio com badge de contagem.
 *
 * Slugs canônicos no MultiSelect de status (sem `ocioso` — controlado
 * pelo switch dedicado), persistência do threshold de ociosidade em
 * localStorage, input de minutos com borda amarela quando < 3 (corrige
 * no blur).
 *
 * @module modules/monitoring/queues/queue-options-sheet
 */

"use client";

import { Switch } from "@/components/Form/Fields/Switch";
import {
  MultiSelect,
  MultiSelectCustom,
} from "@/components/Form/Fields/MultiSelect";
import { FilterDrawer, Separator, Card, CardHeader } from "@/components";
import { DialerQueueBadge } from "@/modules/common";
import { IdleFilterControl } from "../_shared/idle-filter-control";

export interface QueueFilters {
  queueIds: string[];
  statuses: string[];
  showOfflineMembers: boolean;
  showAgents: boolean;
  showExtensions: boolean;
  idleEnabled: boolean;
  idleMinutes: number;
}

export const DEFAULT_QUEUE_FILTERS: QueueFilters = {
  queueIds: [],
  statuses: [],
  showOfflineMembers: false,
  showAgents: true,
  showExtensions: true,
  idleEnabled: false,
  idleMinutes: 3,
};

interface QueueOptionsSheetProps {
  /** State pendente (alterações do usuário no drawer antes de Aplicar). */
  filters: QueueFilters;
  /** Callback para atualizar o pending state durante a digitação. */
  onChange: (next: QueueFilters) => void;
  /** Commita pending para o filtro real (chamado pelo botão "Aplicar"). */
  onApply: () => void;
  /** Reseta filtros para o default (chamado pelo botão "Limpar Filtros"). */
  onClear: () => void;
  /** Quantidade de filtros ativos (já commitados) — exibida no badge do trigger. */
  activeFiltersCount: number;
  /** Filas disponíveis. `name` = nome da fila; `number` = ramal/número. */
  queues: {
    value: string;
    name: string;
    number: string;
    isDialer?: boolean;
    campaignName?: string | null;
  }[];
}

/**
 * Slugs canônicos do `AgentStatusAlias`. "ocioso" NÃO aparece — é controlado
 * pelo switch dedicado abaixo, com regra de threshold (idleMinutes).
 */
const STATUS_OPTIONS = [
  { value: "disponivel", label: "Disponível" },
  { value: "originando", label: "Originando" },
  { value: "recebendo", label: "Recebendo" },
  { value: "emuso", label: "Em Ligação" },
  { value: "pausa_produtiva", label: "Pausa produtiva" },
  { value: "pausa_improdutiva", label: "Pausa improdutiva" },
  { value: "atraso", label: "Atraso" },
  { value: "bloqueado", label: "Bloqueado" },
  { value: "indisponivel", label: "Indisponível" },
];

export function QueueOptionsSheet({
  filters,
  onChange,
  onApply,
  onClear,
  activeFiltersCount,
  queues,
}: QueueOptionsSheetProps) {
  const upd = <K extends keyof QueueFilters>(key: K, value: QueueFilters[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <FilterDrawer
      title="Opções do Monitoramento"
      description="Filas"
      filters={filters as unknown as Record<string, unknown>}
      onApplyFilters={onApply}
      onClearFilters={onClear}
      triggerButtonText=""
      activeFiltersCount={activeFiltersCount}
      width="md"
    >
      <div className="space-y-6">
        <Card className="space-y-3 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Filtrar Filas (max. 5)
          </CardHeader>
          <MultiSelectCustom
            name="queueIds"
            options={queues.map((q) => {
              // Só o nome + ícone de discador (megafone) nas filas de campanha.
              const display = (
                <span className="inline-flex items-center gap-1.5">
                  {q.name}
                  {q.isDialer && (
                    <DialerQueueBadge campaignName={q.campaignName} />
                  )}
                </span>
              );
              return {
                value: q.value,
                // Busca por nome OU número.
                searchValue: `${q.name} ${q.number}`,
                render: display,
                badgeLabel: display,
              };
            })}
            value={filters.queueIds.slice(0, 5)}
            onChange={(v) => upd("queueIds", v.slice(0, 5))}
            placeholder="Selecione (max. 5)"
            max={5}
          />
        </Card>

        <Card className="space-y-3 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Status
          </CardHeader>
          <MultiSelect
            name="queue-statuses"
            options={STATUS_OPTIONS}
            value={filters.statuses}
            onChange={(v) => upd("statuses", v)}
            placeholder="Todos os status"
          />
        </Card>

        <Card className="space-y-3 p-4">
          <CardHeader className="text-xs font-semibold uppercase tracking-wider text-muted-foreground p-0">
            Filtrar Membros
          </CardHeader>
          <div className="flex items-center justify-between">
            <span className="text-sm text-foreground">
              Exibir indisponíveis / Offline
            </span>
            <Switch
              name="showOfflineMembers"
              checked={filters.showOfflineMembers}
              onCheckedChange={(v) => upd("showOfflineMembers", v)}
              forceStandalone
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <span className="text-sm text-foreground">Exibir Agentes</span>
            <Switch
              name="showAgents"
              checked={filters.showAgents}
              onCheckedChange={(v) => upd("showAgents", v)}
              forceStandalone
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <span className="text-sm text-foreground">Exibir Ramais</span>
            <Switch
              name="showExtensions"
              checked={filters.showExtensions}
              onCheckedChange={(v) => upd("showExtensions", v)}
              forceStandalone
            />
          </div>
        </Card>

        <Card className="space-y-3 p-4">
          <IdleFilterControl
            enabled={filters.idleEnabled}
            minutes={filters.idleMinutes}
            onEnabledChange={(v) => upd("idleEnabled", v)}
            onMinutesChange={(v) => upd("idleMinutes", v)}
            switchName="queue-idleEnabled"
            inputName="queue-idleMinutes"
          />
        </Card>
      </div>
    </FilterDrawer>
  );
}
