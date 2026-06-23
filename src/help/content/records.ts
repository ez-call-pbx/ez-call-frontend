/**
 * Ajudas do módulo Registros (call records).
 * @module help/content/records
 */
import type { HelpRegistry } from "../schema";

export const recordsHelp: HelpRegistry = {
  "/call-records": {
    key: "/call-records",
    title: "Registros — Visão Geral",
    subtitle: "Funil consolidado de todas as chamadas",
    overview:
      "Visão única de tudo que aconteceu nas chamadas, somando projetos, departamentos, filas e URA num só funil: quantas entraram, quantas foram atendidas e quantas não. Diferente dos relatórios por módulo (que recortam por ramal/operador), aqui é o panorama geral.",
    cards: [
      {
        label: "Recebidas",
        description: "Total de chamadas que entraram (inclui o que passou pela URA).",
      },
      {
        label: "Realizadas",
        description: "Chamadas feitas para fora (saída + internas).",
      },
      {
        label: "Atendidas",
        description: "Quantas chamadas foram efetivamente atendidas.",
      },
      {
        label: "Não atendidas",
        description: "Perdidas, abandonadas ou encerradas na URA sem atendimento.",
      },
    ],
    charts: [
      {
        title: "Volume de chamadas",
        description:
          "Evolução do volume hora a hora ao longo do dia, separando atendidas de não atendidas.",
      },
      {
        title: "Distribuição por tipo",
        description: "Comparação entre Recebidas e Realizadas no período.",
      },
      {
        title: "Chamadas atendidas vs não atendidas (tabela)",
        description:
          "Totais cruzados (Recebidas/Realizadas/Total × Atendidas/Não atendidas) com a taxa de atendimento ao lado.",
      },
    ],
    glossary: [
      {
        term: "URA",
        definition:
          "Atendimento eletrônico (áudio/menu). Chamadas encerradas na URA contam silenciosamente em recebidas/não atendidas, sem card próprio.",
      },
      {
        term: "Recebidas",
        definition: "Entrada direta + entrada em fila + URA (tudo que chegou).",
      },
    ],
    tips: [
      "Os números do dia têm lag de ~10 min do processamento. Para tempo real, use Monitoramento.",
    ],
  },
  "/call-records/incoming": {
    key: "/call-records/incoming",
    title: "Chamadas Recebidas",
    subtitle: "Registro chamada a chamada das entradas",
    overview:
      "Lista cada chamada recebida (data/hora, origem, destino, ramal/operador que atendeu, duração e desfecho), com gravação quando houver. As abas separam as recebidas diretas das que entraram por fila. Use o botão Baixar para exportar a planilha do período.",
    filters: [
      { label: "Período", description: "Intervalo de datas (limitado a ~1 mês na tela)." },
      {
        label: "Busca / filtros",
        description: "Refina por número, ramal/operador e desfecho da chamada.",
      },
    ],
    glossary: [
      {
        term: "Fila",
        definition:
          "Sub-aba com as chamadas que entraram por uma fila (vs. entrada direta no ramal).",
      },
    ],
    tips: [
      "As três páginas de Chamadas — Recebidas, Realizadas e Internas — são abas do mesmo recurso; alterne pelo seletor no topo.",
      "Baixar exporta exatamente o que está filtrado, em XLSX.",
    ],
  },
  "/call-records/outgoing": {
    key: "/call-records/outgoing",
    title: "Chamadas Realizadas",
    subtitle: "Registro chamada a chamada das saídas",
    overview:
      "Lista cada chamada feita para fora (originada por um ramal/operador): data/hora, destino, duração e desfecho, com gravação quando houver. Use o botão Baixar para exportar a planilha do período.",
    filters: [
      { label: "Período", description: "Intervalo de datas (limitado a ~1 mês na tela)." },
      {
        label: "Busca / filtros",
        description: "Refina por número de destino, ramal/operador e desfecho.",
      },
    ],
    tips: [
      "É uma das abas de Chamadas (Recebidas · Realizadas · Internas). Baixar exporta o que está filtrado, em XLSX.",
    ],
  },
  "/call-records/internal": {
    key: "/call-records/internal",
    title: "Chamadas Internas",
    subtitle: "Registro chamada a chamada entre ramais",
    overview:
      "Lista as chamadas trocadas entre ramais da própria operação (ramal para ramal), com data/hora, origem, destino, duração e desfecho. Use o botão Baixar para exportar a planilha do período.",
    filters: [
      { label: "Período", description: "Intervalo de datas (limitado a ~1 mês na tela)." },
      {
        label: "Busca / filtros",
        description: "Refina por ramal de origem/destino e desfecho.",
      },
    ],
    tips: [
      "É uma das abas de Chamadas (Recebidas · Realizadas · Internas). Baixar exporta o que está filtrado, em XLSX.",
    ],
  },
};
