/**
 * Ajudas do módulo Monitoramento (tempo real).
 * @module help/content/monitoring
 */
import type { HelpRegistry } from "../schema";

export const monitoringHelp: HelpRegistry = {
  "/monitoring": {
    key: "/monitoring",
    title: "Monitoramento — Visão Geral",
    subtitle: "Estado da operação agora, em tempo real",
    overview:
      "Painel ao vivo do estado da operação neste momento: quantos agentes e ramais estão logados, disponíveis, em pausa, em ligação ou offline. Diferente dos Resumos e Relatórios (que têm ~10 min de atraso do processamento), aqui tudo é tempo real, atualizado por WebSocket.",
    cards: [
      {
        label: "Disponível",
        description:
          "Logado, sem pausa e sem chamada — pronto para receber/atender.",
      },
      {
        label: "Em ligação",
        description: "Em uma chamada neste momento.",
      },
      {
        label: "Em pausa",
        description: "Logado, mas pausado (não recebe chamadas).",
      },
      {
        label: "Offline",
        description: "Deslogado / aparelho indisponível — fora da operação.",
      },
    ],
    glossary: [
      {
        term: "DND",
        definition:
          "\"Não perturbe\" — ramal marcado como indisponível para receber, com um motivo (pausa, logout, bloqueio, etc.).",
      },
      {
        term: "Universo",
        definition:
          "O conjunto monitorado = agentes ativos + ramais ativos (não é todo ramal que aparece no fio).",
      },
    ],
    tips: [
      "É tempo real (WebSocket). Para números consolidados do dia (com totais e médias), use os Resumos e Relatórios.",
    ],
  },
  "/monitoring/agents": {
    key: "/monitoring/agents",
    title: "Monitoramento de Agentes",
    subtitle: "Status ao vivo dos operadores",
    overview:
      "Mostra cada operador e seu status agora: disponível, em pausa, em ligação, offline ou em DND (com o motivo). Clique num agente para abrir o painel de supervisão e agir sobre ele.",
    glossary: [
      {
        term: "Disponível",
        definition: "Logado, livre e sem chamada — apto a atender.",
      },
      {
        term: "Em pausa",
        definition:
          "Pausado — não recebe chamadas. Toda pausa coloca o ramal em DND no PBX.",
      },
      {
        term: "DND — motivo",
        definition:
          "O porquê do indisponível: pausa (produtiva/improdutiva), logout, login bloqueado, manual, discador, etc. Aparece no tooltip do status.",
      },
    ],
    tips: [
      "Pelo painel de supervisão (clicando no agente) dá para forçar DND, despausar, deslogar, desligar a chamada em curso e desbloquear.",
      "É tempo real — as ações refletem na hora; o WebSocket reconcilia em seguida.",
    ],
  },
  "/monitoring/queues": {
    key: "/monitoring/queues",
    title: "Monitoramento de Filas",
    subtitle: "Filas e membros ao vivo",
    overview:
      "Mostra cada fila em tempo real: quantas chamadas estão aguardando agora e o status de cada membro (disponível, pausado, em ligação, deslogado). Use para acompanhar gargalos de atendimento no momento.",
    glossary: [
      {
        term: "Aguardando",
        definition: "Chamadas que estão na fila agora, esperando atendimento.",
      },
      {
        term: "Membro",
        definition: "Ramal/agente vinculado à fila para atender suas chamadas.",
      },
      {
        term: "Disponível",
        definition: "Membro logado, sem pausa e sem chamada — apto a receber da fila.",
      },
    ],
    tips: [
      "É tempo real (WebSocket). Para SLA e totais do período, use o módulo Filas (SLA / Resumo da fila).",
    ],
  },
  "/monitoring/extensions": {
    key: "/monitoring/extensions",
    title: "Monitoramento de Ramais",
    subtitle: "Estado do aparelho ao vivo",
    overview:
      "Mostra o estado de cada ramal agora, direto do Asterisk: disponível, em ligação, indisponível ou offline, além de DND (com o motivo). É a visão de tempo real dos aparelhos.",
    glossary: [
      {
        term: "Disponível",
        definition: "Aparelho registrado e livre — pronto para chamadas.",
      },
      {
        term: "Indisponível",
        definition:
          "Aparelho não registrado/inacessível (desligado, sem rede, etc.).",
      },
      {
        term: "Em ligação",
        definition: "O ramal está em uma chamada neste momento.",
      },
      {
        term: "DND",
        definition:
          "\"Não perturbe\" — ramal não recebe chamadas, com um motivo associado.",
      },
    ],
    tips: [
      "É tempo real (WebSocket/AMI). Para o histórico e os totais do ramal, use o Resumo do Ramal e os relatórios do PABX.",
    ],
  },
};
