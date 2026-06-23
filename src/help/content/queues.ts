/**
 * Ajudas do módulo Filas.
 * @module help/content/queues
 */
import type { HelpRegistry } from "../schema";

export const queuesHelp: HelpRegistry = {
  "/queues": {
    key: "/queues",
    title: "Filas — Visão Geral",
    subtitle: "Panorama do atendimento em fila hoje",
    overview:
      "Dashboard consolidado das filas hoje: 4 indicadores no topo, o volume ao longo do dia, o ranking das filas com atividade e uma tabela de performance por fila. A fila é receptiva — toda chamada que entra é atendida ou abandonada. Todas as filas ativas aparecem, mesmo sem movimento.",
    cards: [
      {
        label: "Total de chamadas",
        description: "Total de chamadas oferecidas às filas no dia.",
      },
      {
        label: "Atendidas",
        description: "Chamadas atendidas por um membro das filas.",
      },
      {
        label: "Tempo médio de espera",
        description: "Quanto, em média, as chamadas esperaram na fila antes de atender.",
      },
      {
        label: "Taxa de abandono",
        description: "Percentual das chamadas que desistiram antes do atendimento.",
        formula: "Abandonadas ÷ recebidas × 100",
      },
    ],
    charts: [
      {
        title: "Volume de chamadas",
        description:
          "Evolução do volume hora a hora ao longo do dia, separando atendidas de abandonadas.",
      },
      {
        title: "Filas com atividade (ranking)",
        description:
          "Cards das filas com movimento. Clique no nome de uma fila para abrir o resumo dela; use 'Ver todos' para a lista completa.",
      },
      {
        title: "Performance por fila (tabela)",
        description:
          "Métricas ponderadas por volume de cada fila: Atendidas, Abandonadas, TMA, TME (tempo médio de espera), % Abandono e SLA. Filas do discador aparecem marcadas 'Discador'.",
      },
    ],
    glossary: [
      {
        term: "Fila",
        definition:
          "Ponto de distribuição que recebe chamadas e as entrega aos membros (ramais/agentes).",
      },
      {
        term: "SLA",
        definition:
          "Nível de serviço — % de chamadas atendidas dentro do tempo-meta.",
      },
      {
        term: "TME / Abandono",
        definition: "Tempo médio de espera na fila / chamada que desligou antes de ser atendida.",
      },
    ],
    tips: [
      "Os números do dia têm lag de ~10 min do processamento. Para o estado ao vivo (aguardando agora), use Monitoramento ou o resumo da fila.",
    ],
  },
  "/queues/manage": {
    key: "/queues/manage",
    title: "Gestão de Filas",
    subtitle: "Filas e seus membros",
    overview:
      "Lista as filas e permite gerenciar os membros de cada uma (adicionar/remover ramais ou agentes). As alterações são aplicadas no Asterisk — uma fila/membro novo só passa a receber chamadas depois que a configuração é recarregada.",
    filters: [{ label: "Busca", description: "Filtra as filas pelo nome." }],
    glossary: [
      {
        term: "Membro",
        definition: "Ramal ou agente vinculado à fila para atender suas chamadas.",
      },
      {
        term: "Disponível",
        definition:
          "Membro logado, sem pausa e sem chamada — apto a receber da fila.",
      },
    ],
    tips: [
      "O status de cada membro (disponível, pausado, deslogado, em ligação) vem do Asterisk em tempo real.",
      "Ao criar uma fila ou adicionar membros, pode ser preciso recarregar a configuração para que passem a valer.",
    ],
    relatedModals: [
      { key: "modal:queue-members", label: "Adicionar membros à fila" },
    ],
  },
  "/queues/sla": {
    key: "/queues/sla",
    title: "SLA das Filas",
    subtitle: "Nível de serviço por fila",
    overview:
      "Mostra o nível de serviço de cada fila no período: o percentual de chamadas atendidas dentro do tempo-meta de espera. Quanto maior o SLA, mais rápido as chamadas estão sendo atendidas.",
    filters: [
      { label: "Período", description: "Intervalo de datas analisado." },
      { label: "Fila", description: "Restringe a uma fila específica." },
    ],
    glossary: [
      {
        term: "SLA",
        definition:
          "% de chamadas atendidas dentro do tempo-meta (ex.: ≤ 20s).",
      },
      {
        term: "Tempo-meta",
        definition:
          "Tempo máximo de espera considerado aceitável para uma chamada na fila.",
      },
    ],
  },
  "/queues/sla/evolution": {
    key: "/queues/sla/evolution",
    title: "Evolução do SLA",
    subtitle: "Tendência do nível de serviço no tempo",
    overview:
      "Acompanha o SLA da fila dia a dia ao longo do período escolhido — útil para ver se o atendimento está melhorando ou piorando e identificar dias problemáticos.",
    filters: [
      { label: "Período", description: "Intervalo de datas do gráfico." },
      { label: "Fila", description: "Fila cuja evolução de SLA será exibida." },
    ],
    glossary: [
      {
        term: "SLA",
        definition:
          "% de chamadas atendidas dentro do tempo-meta de espera.",
      },
    ],
  },
  "/queues/[extension]/summary": {
    key: "/queues/[extension]/summary",
    title: "Resumo da Fila",
    subtitle: "Fila ao vivo, nível de serviço do dia e histórico",
    overview:
      "Painel completo de uma fila. No topo: o nome e o estado AGORA (quantas chamadas aguardando, e os membros total/disponíveis/em pausa/em ligação — ao vivo). Abaixo, duas abas — Dados do Dia e Histórico. A fila é receptiva: toda chamada é atendida ou abandonada. Mesmo sem movimento, os blocos aparecem vazios para guiar a tela.",
    cards: [
      {
        label: "Aguardando / Membros / Disponíveis / Em pausa / Em ligação (cabeçalho, ao vivo)",
        description:
          "Estado da fila neste momento: chamadas esperando + situação dos membros. Vem do Asterisk em tempo real.",
      },
      {
        label: "Recebidas (Volume)",
        description: "Total de chamadas oferecidas à fila no dia (atendidas + abandonadas).",
      },
      { label: "Atendidas (Volume)", description: "Atendidas por um membro da fila." },
      { label: "Abandonadas (Volume)", description: "Desistiram antes do atendimento." },
      {
        label: "Taxa de abandono (Volume)",
        description: "Percentual das recebidas que abandonaram.",
        formula: "Abandonadas ÷ recebidas × 100",
      },
      {
        label: "SLA (Nível de Serviço)",
        description: "Percentual das chamadas atendidas dentro do tempo-meta de espera (≤ N s).",
      },
      { label: "TMA (Nível de Serviço)", description: "Tempo médio de atendimento das atendidas." },
      {
        label: "Espera média (Nível de Serviço)",
        description: "Tempo médio que as chamadas ficaram na fila antes de atender.",
      },
      {
        label: "Abandono médio (Nível de Serviço)",
        description: "Tempo médio que esperaram antes de desistir.",
      },
    ],
    charts: [
      {
        title: "Distribuição por faixas de espera (Dados do Dia)",
        description:
          "Barras por faixa de tempo de espera (≤10s, ≤20s … ≤60s), mostrando quantas foram atendidas e quantas abandonaram em cada faixa — detalha o SLA.",
      },
      {
        title: "Chamadas por hora do dia (Dados do Dia)",
        description: "Volume hora a hora, separando recebidas, atendidas e abandonadas.",
      },
      {
        title: "Aguardando agora — tabela ao vivo (Dados do Dia)",
        description: "Lista as chamadas que estão na fila neste momento, esperando atendimento.",
      },
      {
        title: "Volume de chamadas (Histórico)",
        description: "Linha do volume diário no período escolhido (7/30/60/90 dias).",
      },
      {
        title: "SLA ao longo do tempo (Histórico)",
        description: "Linha do nível de serviço por dia — tendência da rapidez de atendimento.",
      },
    ],
    glossary: [
      {
        term: "Recebidas (offered)",
        definition: "Chamadas oferecidas à fila = atendidas + abandonadas.",
      },
      {
        term: "SLA",
        definition: "% de chamadas atendidas dentro do tempo-meta de espera (ex.: ≤ 20s).",
      },
      {
        term: "Aguardando agora",
        definition: "Chamadas que estão na fila neste momento, esperando atendimento.",
      },
    ],
    tips: [
      "Duas abas: Dados do Dia (estado ao vivo, KPIs de volume e nível de serviço, distribuição por faixas, por hora, aguardando agora e ranking de membros) e Histórico (7/30/60/90 dias: Volume + SLA).",
      "Na seção de membros, clique num ramal/agente para abrir o resumo dele.",
      "O cabeçalho e 'Aguardando agora' são AO VIVO (Asterisk); os números do dia têm lag de ~10 min do processamento.",
    ],
  },
};
