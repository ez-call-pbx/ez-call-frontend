/**
 * Ajudas do Painel do Operador.
 * @module help/content/operator
 */
import type { HelpRegistry } from "../schema";

export const operatorHelp: HelpRegistry = {
  "/operator/dashboard": {
    key: "/operator/dashboard",
    title: "Painel do Operador",
    subtitle: "Sua central de trabalho durante o expediente",
    overview:
      "É a tela onde você trabalha. No topo: seu tempo logado, o estado do seu softphone, a conexão e o seletor de pausa. À esquerda: sua jornada do dia, o resumo das suas chamadas e seus últimos eventos. À direita: suas chamadas agendadas e as de hoje. As chamadas do discador chegam aqui automaticamente em um card. Mesmo sem movimento, os blocos aparecem para guiar você.",
    cards: [
      {
        label: "Tempo logado (cabeçalho)",
        description: "Há quanto tempo você está logado no painel hoje.",
      },
      {
        label: "Estado do softphone (cabeçalho)",
        description: "Se o seu aparelho/softphone está registrado e pronto para receber.",
      },
      {
        label: "Conexão (cabeçalho)",
        description: "Indicador do tempo real (WebSocket) — verde quando o painel está conectado.",
      },
      {
        label: "Jornada de Trabalho",
        description: "Quanto tempo você ficou logado, livre e em pausa hoje — acompanha sua produtividade.",
      },
      {
        label: "Resumo do dia",
        description: "Suas chamadas no dia, com o tempo médio de atendimento (TMA).",
      },
    ],
    charts: [
      {
        title: "Resumo do dia (gráfico)",
        description:
          "Barras das suas chamadas por período, separando atendidas de não atendidas.",
        series: [
          { label: "Tudo / Recebidas / Originadas", meaning: "Seletor no topo do bloco — alterna o que o gráfico e os números mostram (com a contagem em cada opção)" },
          { label: "Atendidas / Não atendidas", meaning: "As cores de cada barra" },
        ],
      },
      {
        title: "Últimos eventos",
        description: "Linha do tempo dos seus logins e pausas de hoje.",
      },
      {
        title: "Agendadas (rail à direita)",
        description:
          "Seus retornos (callbacks) marcados, com selo vermelho para os atrasados. Clique para discar ou tabular.",
      },
      {
        title: "Chamadas de hoje (rail à direita)",
        description:
          "Histórico das suas chamadas do dia (hora · direção · nome · desfecho ✓atendida/✕perdida). Uma pendência do discador aparece em âmbar com 'Tabular'. 'Ver todas' abre a lista completa.",
      },
    ],
    glossary: [
      {
        term: "Tabular",
        definition:
          "Registrar o desfecho de uma chamada do discador (resultado do contato).",
      },
      {
        term: "Callback",
        definition: "Retorno agendado para falar com o contato em outro momento.",
      },
      {
        term: "Pausa",
        definition:
          "Tirar-se da fila de atendimento (almoço, feedback, etc.) pelo seletor no topo.",
      },
    ],
    tips: [
      "Se você tem uma tabulação pendente do discador, o sistema bloqueia despausar/voltar a receber e logout até você tabular — a pendência fica clicável em 'Chamadas de hoje'.",
      "Quando o discador toca o seu ramal, abre um card de chamada entrante; ao atender, a tela de tabulação abre sozinha.",
      "Se uma pausa ou o login exceder o limite, aparece uma tela de bloqueio — só um supervisor desbloqueia.",
    ],
    relatedModals: [
      { key: "modal:operator-tabulation", label: "Tabular chamada" },
      { key: "modal:operator-calls", label: "Minhas chamadas (Ver todas)" },
    ],
  },
};
