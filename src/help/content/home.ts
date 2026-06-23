/**
 * Ajudas da Home e da Lista Telefônica.
 * @module help/content/home
 */
import type { HelpRegistry } from "../schema";

export const homeHelp: HelpRegistry = {
  "/": {
    key: "/",
    title: "Início",
    subtitle: "Visão consolidada da operação hoje",
    overview:
      "Tela inicial com o panorama do dia somando PABX e Call Center: volume de chamadas, qualidade do atendimento e o estado dos departamentos e projetos. É o ponto de partida — daqui você navega para os módulos pelo menu lateral.",
    cards: [
      {
        label: "Chamadas hoje",
        description: "Total de chamadas movimentadas no dia (entradas + saídas).",
      },
      {
        label: "Taxa de atendimento",
        description: "Percentual das recebidas que foram atendidas.",
        formula: "Atendidas ÷ recebidas × 100",
      },
      {
        label: "Ramais ativos",
        description: "Ramais cadastrados e habilitados na operação.",
      },
      {
        label: "Agentes online",
        description: "Operadores logados no painel neste momento.",
      },
    ],
    charts: [
      {
        title: "Volume de chamadas",
        description:
          "Evolução do volume ao longo do dia, por hora (atendidas × não atendidas).",
      },
      {
        title: "Departamentos / Projetos",
        description:
          "Resumo por entidade. Clique no nome de um departamento ou projeto para abrir o resumo dele.",
      },
    ],
    tips: [
      "Os números do dia têm um pequeno atraso (~10 min) do processamento. Para tempo real, use Monitoramento.",
    ],
  },
  "/phone-list": {
    key: "/phone-list",
    title: "Lista Telefônica",
    subtitle: "Catálogo de ramais para consulta rápida",
    overview:
      "Diretório interno com nome, ramal e departamento de cada contato — para localizar rapidamente o número de alguém. Disponível também pelo ícone de agenda no topo de qualquer tela.",
    filters: [
      {
        label: "Busca",
        description: "Filtra por nome, ramal ou departamento.",
      },
    ],
  },
};
