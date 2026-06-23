/**
 * Ajudas do módulo PABX (ramais e departamentos).
 * @module help/content/pbx
 */
import type { HelpRegistry } from "../schema";

export const pbxHelp: HelpRegistry = {
  "/pbx": {
    key: "/pbx",
    title: "PABX — Visão Geral",
    subtitle: "Panorama dos ramais e departamentos hoje",
    overview:
      "Dashboard consolidado do PABX hoje: 4 indicadores no topo, o volume ao longo do dia, o ranking dos departamentos e um resumo de atendidas × não atendidas. Todos os departamentos ativos aparecem, mesmo sem chamadas no dia.",
    cards: [
      {
        label: "Total de chamadas",
        description: "Tudo que o PABX movimentou no dia (recebidas + realizadas).",
      },
      {
        label: "Recebidas",
        description:
          "Chamadas que entraram para os ramais (entrada direta + atendidas em fila).",
      },
      {
        label: "Realizadas",
        description: "Chamadas feitas pelos ramais (saída + internas).",
      },
      {
        label: "Taxa de atendimento",
        description: "Percentual das recebidas que foram atendidas.",
        formula: "Atendidas ÷ recebidas × 100",
      },
    ],
    charts: [
      {
        title: "Volume de chamadas",
        description:
          "Evolução do volume hora a hora ao longo do dia, separando atendidas de não atendidas.",
      },
      {
        title: "Departamentos (ranking)",
        description:
          "Cards dos departamentos com chamadas, atendidas e não atendidas. Clique no nome de um departamento para abrir o resumo dele.",
      },
      {
        title: "Chamadas atendidas vs não atendidas (tabela)",
        description:
          "Quadro com Recebidas, Realizadas e Total cruzados com Atendidas/Não atendidas, e a taxa de atendimento geral.",
      },
    ],
    glossary: [
      {
        term: "Ramal",
        definition: "Aparelho/conta SIP que faz e recebe chamadas no PABX.",
      },
      {
        term: "Departamento",
        definition: "Agrupamento de ramais (ex.: Financeiro, Comercial).",
      },
    ],
    tips: [
      "Os números do dia têm lag de ~10 min do processamento. Para tempo real, use Monitoramento.",
    ],
  },
  "/pbx/departments": {
    key: "/pbx/departments",
    title: "Departamentos",
    subtitle: "Cadastro e gestão dos departamentos",
    overview:
      "Lista os departamentos do PABX. Cada departamento agrupa ramais e serve de recorte nos relatórios e dashboards. Aqui você cadastra, edita e remove departamentos.",
    filters: [
      { label: "Busca", description: "Filtra os departamentos pelo nome." },
    ],
    glossary: [
      {
        term: "Departamento",
        definition:
          "Agrupamento lógico de ramais — base para relatórios e resumos por área.",
      },
    ],
    relatedModals: [
      { key: "modal:department-form", label: "Cadastrar / editar departamento" },
    ],
  },
  "/pbx/extensions": {
    key: "/pbx/extensions",
    title: "Ramais",
    subtitle: "Cadastro e gestão dos ramais",
    overview:
      "Lista os ramais cadastrados. Cada ramal é uma conta SIP vinculada a um departamento, com senha e código de conta próprios. Aqui você cadastra, edita e remove ramais.",
    filters: [
      {
        label: "Busca",
        description: "Filtra por nome, número do ramal ou código.",
      },
      {
        label: "Departamento",
        description: "Mostra apenas ramais de um departamento específico.",
      },
    ],
    glossary: [
      {
        term: "Ramal",
        definition: "Conta SIP (número) que faz e recebe chamadas.",
      },
      {
        term: "Código de conta",
        definition:
          "Identificador interno do ramal (account code) usado em rotas e relatórios.",
      },
    ],
    relatedModals: [
      { key: "modal:extension-form", label: "Cadastrar / editar ramal" },
    ],
  },
  "/pbx/departments/[id]/summary": {
    key: "/pbx/departments/[id]/summary",
    title: "Resumo do Departamento",
    subtitle: "Estado ao vivo, dados do dia e histórico do departamento",
    overview:
      "Painel completo de um departamento (um agrupamento de ramais). No topo: o nome, o total de ramais e o estado dos aparelhos AGORA (ao vivo). Abaixo, duas abas — Dados do Dia e Histórico. Mesmo quando ainda não houve chamadas, todos os blocos aparecem (vazios), para você saber o que a tela mostra quando houver movimento. Use o botão Atualizar dados (no topo) para forçar uma releitura.",
    cards: [
      {
        label: "Estado dos ramais (cabeçalho, ao vivo)",
        description:
          "Contadores em tempo real dos aparelhos do departamento: Livres (registrados e prontos), Em uso (em chamada), Indispon. (desligados/sem registro) e Desconhec. (estado não reportado). Vêm do Asterisk, não do processamento.",
      },
      {
        label: "Total (aba Dados do Dia)",
        description: "Total de chamadas do departamento no dia.",
      },
      {
        label: "Atendidas",
        description: "Quantas dessas chamadas foram atendidas por um ramal.",
      },
      {
        label: "Não atendidas",
        description: "Perdidas ou abandonadas — não chegaram a ser atendidas.",
      },
      {
        label: "Taxa de Atendimento",
        description: "Percentual das chamadas que foram atendidas.",
        formula: "Atendidas ÷ total × 100",
      },
      {
        label: "TMA",
        description:
          "Tempo médio de atendimento — duração média da conversa por chamada atendida.",
      },
      {
        label: "Falado",
        description: "Tempo total em conversação (soma de todas as chamadas).",
      },
      {
        label: "Esperando",
        description: "Tempo total tocando antes de atender (ring).",
      },
      {
        label: "Duração total",
        description:
          "Tempo total das chamadas de ponta a ponta (wall-clock, inclui toque + conversa).",
      },
    ],
    charts: [
      {
        title: "Chamadas por hora do dia (aba Dados do Dia)",
        description:
          "Evolução do volume hora a hora ao longo do dia de hoje — mostra os picos de movimento.",
      },
      {
        title: "Chamadas por direção (aba Dados do Dia)",
        description:
          "Barras por direção da chamada, cada uma separando atendidas de não atendidas.",
        series: [
          { label: "Recebidas", meaning: "Chamadas que entraram nos ramais" },
          { label: "Originadas", meaning: "Chamadas feitas pelos ramais" },
          { label: "Internas", meaning: "Chamadas entre ramais da operação" },
        ],
      },
      {
        title: "Por tipo de chamada — tabela (aba Dados do Dia)",
        description:
          "Detalhamento por direção (Recebidas/Originadas/Internas) com Total, Atendidas, Não atendidas, TMA, Falado e Esperando de cada uma. As linhas são clicáveis para detalhar.",
      },
      {
        title: "Volume de chamadas (aba Histórico)",
        description:
          "Linha do volume diário no período escolhido (7/30/60/90 dias), comparando Total e Atendidas.",
      },
      {
        title: "Tempo médio de atendimento — TMA (aba Histórico)",
        description: "Linha do TMA por dia no período — mostra a tendência da duração das chamadas.",
      },
    ],
    glossary: [
      {
        term: "Recebidas / Originadas / Internas",
        definition:
          "Direção da chamada: que entrou no ramal, que o ramal fez, ou entre ramais.",
      },
      {
        term: "Em uso / Indisponível",
        definition:
          "Estado do aparelho (Asterisk): em chamada agora / desligado ou sem registro.",
      },
      {
        term: "TMA",
        definition: "Tempo Médio de Atendimento (conversa por chamada atendida).",
      },
    ],
    tips: [
      "Duas abas: Dados do Dia (estado ao vivo, KPIs, gráficos e ranking de hoje) e Histórico (evolução em 7/30/60/90 dias).",
      "A aba Histórico tem seletor de período + 4 indicadores (Chamadas total, Taxa de atendimento, TMA médio, Tempo falado) + 2 gráficos (Volume e TMA). É só de chamadas — métricas de jornada existem apenas no resumo do operador (Call Center).",
      "O cabeçalho (livres/em uso/indisponíveis) é AO VIVO, direto do Asterisk; já os números de chamadas do dia têm lag de ~10 min do processamento.",
      "Na seção 'Ramais com chamadas', clique num ramal para abrir o resumo dele.",
    ],
    relatedModals: [
      { key: "modal:call-type-records", label: "Chamadas por tipo (clicando na tabela)" },
    ],
  },
  "/pbx/extensions/[extension]/summary": {
    key: "/pbx/extensions/[extension]/summary",
    title: "Resumo do Ramal",
    subtitle: "Chamadas e estado do aparelho — dia e histórico",
    overview:
      "Resumo enxuto de um ramal. No topo: nome, número, departamento e o estado do aparelho AGORA (device state ao vivo). Abaixo, duas abas — Dados do Dia e Histórico. Por ser um ramal (não um operador), não há métricas de jornada/produtividade — para isso, veja o Resumo do Operador no Call Center. Mesmo sem chamadas, os blocos aparecem vazios para guiar a tela.",
    cards: [
      {
        label: "Estado do aparelho (cabeçalho, ao vivo)",
        description:
          "Situação do ramal agora, direto do Asterisk: livre, Em uso (em chamada), Indisponível (desligado/sem registro) ou desconhecido.",
      },
      { label: "Total (Chamadas)", description: "Total de chamadas do ramal no dia." },
      { label: "Atendidas (Chamadas)", description: "Quantas o ramal atendeu." },
      { label: "Não atendidas (Chamadas)", description: "Recebidas que não foram atendidas." },
      {
        label: "Taxa de Atendimento (Chamadas)",
        description: "Percentual das recebidas que o ramal atendeu.",
        formula: "Atendidas ÷ recebidas × 100",
      },
      { label: "TMA (Tempos)", description: "Tempo médio de conversa por chamada atendida." },
      { label: "Falado (Tempos)", description: "Tempo total em conversação." },
      { label: "Esperando (Tempos)", description: "Tempo total tocando antes de atender." },
      {
        label: "Duração total (Tempos)",
        description: "Tempo somado de todas as chamadas (toque + conversa).",
      },
    ],
    charts: [
      {
        title: "Chamadas por hora do dia (Dados do Dia)",
        description: "Volume hora a hora ao longo do dia.",
      },
      {
        title: "Chamadas por direção (Dados do Dia)",
        description: "Barras por direção (recebidas/originadas/internas), separando atendidas de não atendidas.",
      },
      {
        title: "Por tipo de chamada — tabela (Dados do Dia)",
        description: "Total/Atendidas/Não atendidas/TMA/Falado/Esperando por direção.",
      },
      {
        title: "Volume de chamadas (Histórico)",
        description: "Linha do volume diário no período (7/30/60/90 dias).",
      },
      {
        title: "Tempo médio de atendimento — TMA (Histórico)",
        description: "Linha do TMA por dia no período.",
      },
    ],
    glossary: [
      { term: "Falado", definition: "Tempo total efetivamente em conversa." },
      { term: "Esperando", definition: "Tempo aguardando/tocando antes de atender." },
      {
        term: "Em uso / Indisponível",
        definition: "Estado do aparelho (Asterisk): em chamada / desligado ou sem registro.",
      },
    ],
    tips: [
      "Duas abas: Dados do Dia (estado do aparelho, KPIs e gráficos de hoje) e Histórico (7/30/60/90 dias: 3 indicadores — Chamadas total, TMA médio, Tempo falado — + gráficos de Volume e TMA). É só de chamadas.",
      "O estado do aparelho é AO VIVO (AMI); os números de chamadas do dia têm lag de ~10 min do processamento.",
    ],
    relatedModals: [
      { key: "modal:call-type-records", label: "Chamadas por tipo (clicando na tabela)" },
    ],
  },
  "/pbx/reports/synthetic": {
    key: "/pbx/reports/synthetic",
    title: "Relatório Sintético — PABX",
    subtitle: "Totais consolidados por ramal",
    overview:
      "Resume o movimento de cada ramal em totais (uma linha por ramal), sem listar chamada a chamada. Use para comparar volume e tempos entre ramais num período. Para ver chamada a chamada, use o Analítico.",
    filters: [
      {
        label: "Período",
        description: "Intervalo de datas analisado (máx. 1 mês).",
      },
      {
        label: "Tipo de chamada",
        description:
          "Filtra pela origem (entrada, entrada em fila, saída, interna).",
      },
      {
        label: "Modo de exibição",
        description:
          "Total = só a linha de total por ramal; Completo = todos os tipos + total; Por tipo = escolhe tipos específicos (sem total).",
      },
      {
        label: "Departamento",
        description: "Restringe a ramais de um departamento.",
      },
    ],
    glossary: [
      {
        term: "TMA",
        definition:
          "Tempo Médio de Atendimento (conversa por chamada atendida).",
      },
      {
        term: "Sintético",
        definition:
          "Relatório de totais agregados (vs. Analítico, chamada a chamada).",
      },
    ],
    tips: [
      "Cada linha é um ramal, com colunas agrupadas de Chamadas (Atendidas/Não atendidas/Total) e Tempos (Espera/Falado/Tempo total/TMA).",
      "Use o botão Baixar (no topo) para exportar exatamente o que está filtrado em planilha (XLSX).",
    ],
  },
  "/pbx/reports/analytic": {
    key: "/pbx/reports/analytic",
    title: "Relatório Analítico — PABX",
    subtitle: "Chamada a chamada, com gravação",
    overview:
      "Lista cada chamada individualmente (data/hora, ramal, origem/destino, duração, desfecho e tipo), com player e download da gravação quando houver. Use para auditar chamadas específicas. Para totais por ramal, use o Sintético.",
    filters: [
      { label: "Período", description: "Intervalo de datas (máx. 1 mês)." },
      {
        label: "Tipo de chamada",
        description:
          "Filtra pela origem (entrada, entrada em fila, saída, interna).",
      },
      {
        label: "Departamento",
        description: "Restringe a ramais de um departamento.",
      },
      { label: "Ramal", description: "Mostra só as chamadas de um ramal." },
    ],
    glossary: [
      {
        term: "Analítico",
        definition: "Relatório chamada a chamada (vs. Sintético, totais).",
      },
    ],
    tips: [
      "A coluna Áudio só traz player/download quando a chamada foi gravada. Em desenvolvimento o playback fica indisponível; gravação real só em produção.",
      "Use o botão Baixar (no topo) para exportar as chamadas filtradas em planilha (XLSX).",
    ],
  },
};
