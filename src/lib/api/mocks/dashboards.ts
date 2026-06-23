/**
 * Dashboard name fallbacks — dicionários id → nome usados como fallback
 * em adapters que devem renderizar mesmo quando o backend não envia
 * `name`. NÃO são mocks da demo — são dados de constante neutros.
 *
 * O caminho de mock real (modo apresentação) vive em
 * `@/lib/presentation/factories/dashboards-raw`.
 *
 * @module lib/api/mocks/dashboards
 */

const DEPARTMENT_NAMES: Record<string, string> = {
  "1": "Comercial",
  "2": "Financeiro",
  "3": "Diretoria",
  "4": "Suporte Técnico",
  "5": "Recursos Humanos",
  "6": "Faturamento",
  "7": "Marketing",
  "8": "Jurídico",
  "9": "TI",
  "10": "Operações",
};

const PROJECT_NAMES: Record<string, string> = {
  "1": "Cobrança Ativa",
  "2": "Pesquisa NPS",
  "3": "Vendas Outbound",
  "4": "Retenção",
  "5": "SAC Premium",
  "6": "Suporte N1",
  "7": "Backoffice",
  "8": "Telemarketing",
};

const QUEUE_NAMES: Record<string, string> = {
  "100": "Fila Geral",
  "101": "Atendimento",
  "102": "Cobrança",
  "103": "Vendas",
  "104": "Suporte",
};

export {
  DEPARTMENT_NAMES as mockDepartmentNames,
  PROJECT_NAMES as mockProjectNames,
  QUEUE_NAMES as mockQueueNames,
};
