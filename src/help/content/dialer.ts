/**
 * Ajudas do módulo Discador.
 * @module help/content/dialer
 */
import type { HelpRegistry } from "../schema";

export const dialerHelp: HelpRegistry = {
  "/dialer": {
    key: "/dialer",
    title: "Discador — Visão Geral",
    subtitle: "Panorama das campanhas ativas",
    overview:
      "Dashboard operacional do discador: 4 indicadores no topo mostram o que está acontecendo agora, e abaixo cada campanha ativa aparece em um card com seu progresso e o gráfico de discagens por hora. Para gerir as campanhas (criar/editar/pausar), abra Campanhas.",
    cards: [
      {
        label: "Campanhas em operação",
        description: "Quantas campanhas estão discando agora (ativas e dentro da janela).",
      },
      {
        label: "Agentes disponíveis",
        description: "Agentes livres para receber as chamadas conectadas pelo discador.",
      },
      {
        label: "Chamadas em curso",
        description: "Chamadas que o discador está fazendo/conectando neste momento.",
      },
      {
        label: "Sucesso hoje",
        description: "Contatos concluídos com sucesso no dia.",
      },
    ],
    charts: [
      {
        title: "Campanhas ativas (cards)",
        description:
          "Uma faixa por campanha ativa, com o progresso (em curso, mailing, sucesso hoje) e os chips do tipo de discagem.",
      },
      {
        title: "Discagens por hora (por campanha)",
        description:
          "Dentro de cada campanha ativa, o gráfico de chamadas discadas hora a hora hoje — mostra o ritmo do discador.",
      },
    ],
    glossary: [
      {
        term: "Discador",
        definition:
          "Faz chamadas automaticamente a partir de listas (mailings) e conecta quem atende a um agente, fila ou URA.",
      },
      {
        term: "Em operação",
        definition: "Campanha ativa E dentro da janela (vigência + horário) — só assim ela disca.",
      },
    ],
    tips: [
      "Uma campanha só disca quando está ATIVA e dentro da janela de operação (vigência + horário) — fora disso, não aparece 'em operação'.",
      "Estes números são do momento atual; para o desempenho consolidado e o histórico de uma campanha, abra o detalhe dela.",
    ],
  },
  "/dialer/campaigns/[id]": {
    key: "/dialer/campaigns/[id]",
    title: "Detalhe da Campanha",
    subtitle: "Operação e desempenho de uma campanha",
    overview:
      "Painel completo de uma campanha, organizado em abas. O tipo de discagem define o comportamento: Preditivo (disca em massa e conecta quem atende a um agente livre), Automático (entrega direto, sem fila) ou URA (atende com áudio/menu).",
    tips: [
      "Visão geral: ritmo (pacing), janela de operação e gráficos de desempenho (volume por horário e resultado por desfecho).",
      "Leads: os contatos da campanha, suas tabulações e o histórico de cada um (clique num lead para o Lead 360).",
      "Agentes: métricas por ramal (atendidas, TMA, conversão).",
      "Mailing: as listas de contatos e o progresso de cada uma.",
      "Reciclagens: rediscagem de desfechos selecionados (ex.: não atendeu, ocupado, abandonado).",
    ],
    glossary: [
      {
        term: "Pacing",
        definition: "Ritmo da discagem — quantas chamadas a campanha mantém em paralelo.",
      },
      {
        term: "Mailing",
        definition: "Lista de contatos que a campanha disca.",
      },
      {
        term: "Lead",
        definition: "Um contato da campanha, com seus telefones e tabulações.",
      },
      {
        term: "Reciclagem",
        definition:
          "Reabrir leads de certos desfechos para serem discados de novo.",
      },
      {
        term: "Tabular",
        definition: "Registrar o resultado do contato (desfecho da chamada).",
      },
    ],
    relatedModals: [
      { key: "modal:campaign-form", label: "Editar campanha" },
      { key: "modal:agent-calls", label: "Chamadas do agente (aba Agentes)" },
      { key: "modal:lead-detail", label: "Detalhe do lead / Lead 360 (aba Leads)" },
    ],
  },
  "/dialer/campaigns": {
    key: "/dialer/campaigns",
    title: "Campanhas do Discador",
    subtitle: "Lista e gestão das campanhas",
    overview:
      "Lista todas as campanhas do discador, com status, tipo de discagem e progresso. Aqui você cria novas campanhas, ativa/pausa e abre o detalhe de cada uma para acompanhar o desempenho.",
    filters: [
      { label: "Busca", description: "Filtra campanhas por nome." },
      {
        label: "Status",
        description:
          "Mostra apenas campanhas em um estado (ativa, pausada, arquivada...).",
      },
    ],
    relatedModals: [
      { key: "modal:campaign-form", label: "Nova / editar campanha" },
    ],
  },
};
