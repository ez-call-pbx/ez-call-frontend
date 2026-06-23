/**
 * Schema de preferências de UI do usuário.
 *
 * Fonte canônica do que é armazenado por usuário. Cada feature que precisa
 * persistir preferência declara seu shape aqui — assim TS pega erros de
 * digitação no path e o autocomplete funciona via dot-notation.
 *
 * Estrutura hierárquica:
 *   pref.<userId>.<module>.<panel>.<key>
 *
 * Exemplo de uso:
 *   const [v, setV] = usePreference("monitoring.queues.filters", DEFAULT);
 *
 * Storage atual: localStorage. A interface `PreferenceStorage` permite trocar
 * por backend (sync entre máquinas) sem mexer em consumidor.
 *
 * @module lib/preferences/schema
 */

import type { AgentFilters } from "@/modules/monitoring/agents/agent-options-sheet";
import type { DashboardFilters } from "@/modules/monitoring/dashboard/dashboard-options-sheet";
import type { ExtensionFilters } from "@/modules/monitoring/extensions/extension-options-sheet";
import type { QueueFilters } from "@/modules/monitoring/queues/queue-options-sheet";

import { DEFAULT_AGENT_FILTERS } from "@/modules/monitoring/agents/agent-options-sheet";
import { DEFAULT_DASHBOARD_FILTERS } from "@/modules/monitoring/dashboard/dashboard-options-sheet";
import { DEFAULT_EXTENSION_FILTERS } from "@/modules/monitoring/extensions/extension-options-sheet";
import { DEFAULT_QUEUE_FILTERS } from "@/modules/monitoring/queues/queue-options-sheet";

export interface PreferenceSchema {
  monitoring: {
    dashboard: {
      filters: DashboardFilters;
      kpiVisible: boolean;
    };
    agents: {
      filters: AgentFilters;
      kpiVisible: boolean;
    };
    queues: {
      filters: QueueFilters;
      kpiVisible: boolean;
    };
    extensions: {
      filters: ExtensionFilters;
      kpiVisible: boolean;
    };
  };
  // futuro: callcenter, pbx, etc.
}

/**
 * Defaults usados quando o usuário ainda não tem preferência salva.
 * Reusa as constantes já exportadas por cada options-sheet — fonte única
 * de verdade.
 */
export const PREFERENCE_DEFAULTS: PreferenceSchema = {
  monitoring: {
    dashboard: {
      filters: DEFAULT_DASHBOARD_FILTERS,
      kpiVisible: true,
    },
    agents: {
      filters: DEFAULT_AGENT_FILTERS,
      kpiVisible: true,
    },
    queues: {
      filters: DEFAULT_QUEUE_FILTERS,
      kpiVisible: true,
    },
    extensions: {
      filters: DEFAULT_EXTENSION_FILTERS,
      kpiVisible: true,
    },
  },
};

/**
 * Tipo utilitário que extrai o tipo do valor para um path no schema.
 *
 * Ex.: `PathValue<"monitoring.queues.filters">` → `QueueFilters`.
 *
 * Limitação: apenas paths de até 4 níveis (suficiente para o schema atual).
 * Adicionar mais se o schema crescer.
 */
export type PathValue<P extends string> =
  P extends `${infer A}.${infer B}.${infer C}.${infer D}`
    ? A extends keyof PreferenceSchema
      ? B extends keyof PreferenceSchema[A]
        ? C extends keyof PreferenceSchema[A][B]
          ? D extends keyof PreferenceSchema[A][B][C]
            ? PreferenceSchema[A][B][C][D]
            : never
          : never
        : never
      : never
    : P extends `${infer A}.${infer B}.${infer C}`
      ? A extends keyof PreferenceSchema
        ? B extends keyof PreferenceSchema[A]
          ? C extends keyof PreferenceSchema[A][B]
            ? PreferenceSchema[A][B][C]
            : never
          : never
        : never
      : never;
