/**
 * Ajudas do módulo Call Center.
 * @module help/content/call-center
 */
import type { HelpRegistry } from "../schema";

export const callCenterHelp: HelpRegistry = {
  "/call-center/projects": {
    key: "/call-center/projects",
    title: "Projetos",
    subtitle: "Cadastro e gestão dos projetos do call center",
    overview:
      "Lista os projetos do call center. Cada projeto agrupa operadores e define as pausas disponíveis para eles, além de servir de recorte nos relatórios e dashboards.",
    filters: [{ label: "Busca", description: "Filtra os projetos pelo nome." }],
    relatedModals: [
      { key: "modal:project-form", label: "Cadastrar / editar projeto" },
    ],
  },
  "/call-center/agents": {
    key: "/call-center/agents",
    title: "Operadores",
    subtitle: "Cadastro e gestão dos operadores do call center",
    overview:
      "Lista todos os operadores cadastrados. Cada operador é vinculado a um projeto e usa um ramal para atender. Aqui você cadastra, edita, ativa/inativa e define a senha e as regras de jornada de cada operador.",
    filters: [
      {
        label: "Busca",
        description: "Filtra por nome, ramal ou código do operador.",
      },
      {
        label: "Projeto",
        description: "Mostra apenas operadores de um projeto específico.",
      },
    ],
    relatedModals: [
      { key: "modal:agent-form", label: "Cadastrar / editar operador" },
    ],
  },
  "/call-center/projects/[id]/summary": {
    key: "/call-center/projects/[id]/summary",
    title: "Resumo do Projeto",
    subtitle: "A equipe do projeto: ao vivo, no dia e no histórico",
    overview:
      "Painel completo de um projeto (agrupamento de operadores). No topo: o nome, o total de agentes e quantos estão logados/disponíveis/em pausa/offline AGORA (ao vivo). Abaixo, duas abas — Dados do Dia e Histórico. É o resumo do operador, só que somando a equipe inteira. Mesmo sem movimento, os blocos aparecem vazios para guiar o que a tela mostra.",
    cards: [
      {
        label: "% Logado (Índices)",
        description: "Fração do tempo logado da equipe que foi gasta em chamadas.",
        formula: "Tempo em chamada ÷ tempo logado × 100",
      },
      {
        label: "% Produtivo (Índices)",
        description: "Tempo em chamada sobre o tempo produtivo (em chamada + pausa produtiva).",
      },
      {
        label: "Pausa Total (Índices)",
        description: "Soma do tempo em pausa de toda a equipe no dia.",
      },
      {
        label: "Agentes Logados (Índices)",
        description: "Quantos agentes do projeto estão logados agora (de N no total).",
      },
      { label: "Total (Chamadas)", description: "Total de chamadas do projeto no dia." },
      { label: "Atendidas (Chamadas)", description: "Quantas a equipe atendeu." },
      { label: "Não atendidas (Chamadas)", description: "Perdidas ou abandonadas." },
      {
        label: "Taxa de Atendimento (Chamadas)",
        description: "Percentual das recebidas que foram atendidas.",
        formula: "Atendidas ÷ recebidas × 100",
      },
      { label: "TMA (Tempos)", description: "Tempo médio de conversa por chamada atendida." },
      {
        label: "TMO (Tempos)",
        description: "Tempo Médio Operacional — por chamada, incluindo o pós-atendimento.",
      },
      { label: "Falado (Tempos)", description: "Tempo total da equipe em conversação." },
      { label: "Esperando (Tempos)", description: "Tempo total tocando antes de atender." },
      {
        label: "Logado (Jornada)",
        description: "Soma do tempo logado de todos os agentes do projeto.",
      },
      { label: "Livre (Jornada)", description: "Tempo logado sem chamada e sem pausa." },
      {
        label: "Pausa Produtiva (Jornada)",
        description: "Tempo da equipe em pausas que contam como produção.",
      },
      {
        label: "Pausa Improdutiva (Jornada)",
        description: "Tempo da equipe em pausas fora da operação.",
      },
    ],
    charts: [
      {
        title: "Chamadas por hora do dia (Dados do Dia)",
        description: "Volume hora a hora ao longo do dia — mostra os picos de demanda.",
      },
      {
        title: "Chamadas por direção (Dados do Dia)",
        description: "Barras por direção, separando atendidas de não atendidas.",
        series: [
          { label: "Recebidas", meaning: "Chamadas que a equipe recebeu" },
          { label: "Originadas", meaning: "Chamadas que a equipe fez" },
          { label: "Internas", meaning: "Chamadas entre ramais" },
        ],
      },
      {
        title: "Por tipo de chamada — tabela (Dados do Dia)",
        description: "Total/Atendidas/Não atendidas/TMA/Falado/Esperando por direção.",
      },
      {
        title: "Pausas do dia — rosca (Dados do Dia)",
        description: "Divisão do tempo de pausa da equipe entre Produtivas e Improdutivas.",
      },
      {
        title: "Volume de chamadas (Histórico)",
        description: "Linha do volume diário (Total × Atendidas) no período escolhido.",
      },
      {
        title: "Jornada — composição do tempo logado (Histórico)",
        description: "Barras empilhadas por dia: livre, em chamada e em pausa.",
      },
      {
        title: "Produtividade (Histórico)",
        description: "Linha de TMA/TMO e do % Logado por dia.",
      },
    ],
    glossary: [
      { term: "TMA", definition: "Tempo Médio de Atendimento (conversa por chamada)." },
      { term: "TMO", definition: "Tempo Médio Operacional (atendimento + pós-chamada)." },
      {
        term: "% Logado",
        definition: "Aqui = ocupação: tempo em chamada ÷ tempo logado.",
      },
    ],
    tips: [
      "Duas abas: Dados do Dia (Índices, Chamadas, Tempos, Jornada + gráficos, ranking de agentes, pausas e bloqueios) e Histórico (7/30/60/90 dias com KPIs + gráficos de Volume, Jornada e Produtividade).",
      "Em 'Agentes com chamadas', clique num operador para abrir o resumo individual dele.",
      "O bloco 'Bloqueios do dia' agrega os bloqueios de pausa/login da equipe — vazio quando todos ficaram dentro do limite.",
      "O cabeçalho (logados/disponíveis/em pausa) é AO VIVO; os números de chamadas do dia têm lag de ~10 min do processamento.",
    ],
    relatedModals: [
      { key: "modal:call-type-records", label: "Chamadas por tipo (clicando na tabela)" },
    ],
  },
  "/call-center/reports/synthetic": {
    key: "/call-center/reports/synthetic",
    title: "Relatório Sintético — Call Center",
    subtitle: "Totais consolidados por operador",
    overview:
      "Resume o desempenho de cada operador em totais (uma linha por operador), sem listar chamada a chamada. Use para comparar produtividade e tempos entre operadores num período. Para ver chamada a chamada, use o relatório Analítico.",
    filters: [
      {
        label: "Período",
        description: "Intervalo de datas analisado (máx. 1 mês).",
      },
      {
        label: "Tipo de chamada",
        description:
          "Filtra por origem da chamada (entrada, entrada em fila, saída, interna).",
      },
      {
        label: "Modo de exibição",
        description:
          "Total = só a linha de total por operador; Completo = todos os tipos + total (reconcilia); Por tipo = escolhe tipos específicos (sem total).",
      },
      {
        label: "Projeto",
        description: "Restringe a operadores de um projeto.",
      },
    ],
    glossary: [
      {
        term: "TMA",
        definition:
          "Tempo Médio de Atendimento (conversa por chamada atendida).",
      },
      {
        term: "TMO",
        definition:
          "Tempo Médio Operacional (atendimento + trabalho pós-chamada).",
      },
      {
        term: "SLA",
        definition:
          "Nível de serviço — % de chamadas atendidas dentro do tempo-meta.",
      },
      {
        term: "Sintético",
        definition:
          "Relatório de totais agregados (vs. Analítico, chamada a chamada).",
      },
    ],
    tips: [
      "Cada linha é um operador, com colunas agrupadas: Chamadas (Atendidas/Não atendidas/Total), Tempos (Espera/Falado/Tempo total/TMA) e Jornada (Logado/Livre/Pausa Total/TMO).",
      "Use o botão Baixar (no topo) para exportar exatamente o que está filtrado em planilha (XLSX).",
    ],
  },
  "/call-center": {
    key: "/call-center",
    title: "Call Center — Visão Geral",
    subtitle: "Panorama do atendimento de hoje",
    overview:
      "Dashboard consolidado do call center hoje: 4 indicadores no topo, o volume ao longo do dia, o ranking dos projetos e um resumo de atendidas × não atendidas. Todos os projetos ativos aparecem, mesmo sem chamadas no dia.",
    cards: [
      {
        label: "Total de chamadas",
        description: "Tudo que o call center movimentou no dia (recebidas + realizadas).",
      },
      {
        label: "Recebidas",
        description:
          "Chamadas que entraram (entrada direta + atendidas em fila).",
      },
      {
        label: "Realizadas",
        description: "Chamadas feitas pela equipe (saída + internas).",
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
        title: "Projetos (ranking)",
        description:
          "Cards dos projetos com chamadas, atendidas e não atendidas de cada um. Clique no nome de um projeto para abrir o resumo dele.",
      },
      {
        title: "Chamadas atendidas vs não atendidas (tabela)",
        description:
          "Quadro com Recebidas, Realizadas e Total cruzados com Atendidas/Não atendidas, e a taxa de atendimento geral ao lado.",
      },
    ],
    glossary: [
      {
        term: "Recebidas",
        definition:
          "Entrada direta + atendidas em fila (a fila conta para quem atendeu).",
      },
      {
        term: "Realizadas",
        definition: "Chamadas feitas pela equipe (saída + internas).",
      },
    ],
    tips: [
      "Os cards mostram, na linha do total, quantas foram atendidas (✓) e não atendidas (✗).",
      "Os números do dia têm lag de ~10 min do processamento. Para tempo real, use Monitoramento.",
    ],
  },
  "/call-center/pauses": {
    key: "/call-center/pauses",
    title: "Pausas",
    subtitle: "Cadastro dos tipos de pausa do call center",
    overview:
      "Define os tipos de pausa que os operadores podem usar (ex.: Almoço, Banheiro, Feedback). Cada tipo é classificado como produtivo ou improdutivo e pode ter limite de tempo e tolerância — usados para gerar bloqueios e alimentar o Relatório de Desbloqueios.",
    filters: [
      { label: "Busca", description: "Filtra os tipos de pausa pelo nome." },
      {
        label: "Tipo",
        description: "Mostra apenas pausas produtivas ou apenas improdutivas.",
      },
    ],
    glossary: [
      {
        term: "Produtiva",
        definition:
          "Pausa ligada ao trabalho (ex.: feedback, tabulação) — conta como tempo produtivo.",
      },
      {
        term: "Improdutiva",
        definition:
          "Pausa fora da operação (ex.: almoço, banheiro) — não conta como produtiva e pode ser bloqueável.",
      },
      {
        term: "Limite",
        definition:
          "Tempo máximo permitido na pausa antes de gerar excedente/bloqueio.",
      },
      {
        term: "Tolerância",
        definition:
          "Folga aplicada sobre o limite antes de considerar o tempo excedido.",
      },
    ],
    relatedModals: [
      { key: "modal:pause-form", label: "Cadastrar / editar pausa" },
    ],
  },
  "/call-center/agents/[id]/summary": {
    key: "/call-center/agents/[id]/summary",
    title: "Resumo do Operador",
    subtitle: "Tudo sobre o operador: dia (KPIs, eventos, pausas, bloqueios) e histórico",
    overview:
      "Painel completo de um operador. O cabeçalho traz nome, ramal, projeto e o status do agente (com link 'Ver resumo do projeto'). Abaixo, duas abas — Dados do Dia e Histórico. Mesmo sem movimento, todos os blocos aparecem (vazios), para guiar o que a tela mostra quando houver atividade. O botão 'Atualizar dados' força uma releitura.",
    cards: [
      {
        label: "% Logado (Índices)",
        description: "Quanto da jornada esperada o operador passou logado.",
        formula: "Tempo logado ÷ jornada esperada × 100",
      },
      {
        label: "% Produtivo (Índices)",
        description: "Quanto do tempo foi produtivo (atendendo ou em pausa produtiva).",
        formula: "Tempo produtivo ÷ máx(tempo produtivo, pausa produtiva) × 100",
      },
      {
        label: "Aderência ao Turno (Índices)",
        description: "O quanto cumpriu o turno previsto (entrada/saída no horário).",
      },
      {
        label: "Pausa Total (Índices)",
        description: "Soma de todo o tempo em pausa (produtiva + improdutiva) no dia.",
      },
      { label: "Total (Chamadas)", description: "Total de chamadas do operador no dia." },
      { label: "Atendidas (Chamadas)", description: "Quantas o operador atendeu." },
      { label: "Não atendidas (Chamadas)", description: "Recebidas que ele não atendeu." },
      {
        label: "Taxa de Atendimento (Chamadas)",
        description: "Percentual das recebidas que o operador atendeu.",
        formula: "Atendidas ÷ recebidas × 100",
      },
      {
        label: "TMA (Tempos)",
        description: "Tempo médio de conversa por chamada atendida.",
      },
      {
        label: "TMO (Tempos)",
        description: "Tempo Médio Operacional — por chamada, incluindo o pós-atendimento.",
        formula: "Tempo de produção ÷ nº de chamadas",
      },
      { label: "Falado (Tempos)", description: "Tempo total efetivamente em conversa." },
      {
        label: "Esperando (Tempos)",
        description: "Tempo médio disponível aguardando uma chamada (ring/idle).",
      },
      { label: "Logado (Jornada)", description: "Tempo total conectado ao sistema no dia." },
      {
        label: "Livre (Jornada)",
        description: "Tempo logado sem chamada e sem pausa (disponível).",
      },
      {
        label: "Pausa Produtiva (Jornada)",
        description: "Tempo em pausas que contam como produção (ex.: feedback).",
      },
      {
        label: "Pausa Improdutiva (Jornada)",
        description: "Tempo em pausas fora da operação (ex.: almoço, banheiro).",
      },
    ],
    charts: [
      {
        title: "Chamadas por hora do dia (Dados do Dia)",
        description: "Volume hora a hora ao longo do dia de hoje — mostra os picos.",
      },
      {
        title: "Chamadas por direção (Dados do Dia)",
        description: "Barras por direção, separando atendidas de não atendidas.",
        series: [
          { label: "Recebidas", meaning: "Chamadas que o operador recebeu" },
          { label: "Originadas", meaning: "Chamadas que o operador fez" },
          { label: "Internas", meaning: "Chamadas entre ramais" },
        ],
      },
      {
        title: "Por tipo de chamada — tabela (Dados do Dia)",
        description: "Total/Atendidas/Não atendidas/TMA/Falado/Esperando por direção.",
      },
      {
        title: "Eventos do dia — tabela (Dados do Dia)",
        description:
          "Linha do tempo de logins e pausas do operador. Filtre pelas abas Login, Produtivas e Improdutivas (com contagem).",
      },
      {
        title: "Pausas do dia — rosca (Dados do Dia)",
        description: "Donut com a divisão do tempo de pausa entre Produtivas e Improdutivas.",
      },
      {
        title: "Volume de chamadas (Histórico)",
        description: "Linha do volume diário (Total × Atendidas) no período escolhido.",
      },
      {
        title: "Jornada — composição do tempo logado (Histórico)",
        description: "Barras empilhadas por dia: quanto do tempo logado foi livre, em chamada e em pausa.",
      },
      {
        title: "Produtividade (Histórico)",
        description: "Linha de TMA/TMO e do % Logado por dia — tendência de eficiência.",
      },
    ],
    glossary: [
      { term: "TMA", definition: "Tempo Médio de Atendimento (conversa por chamada)." },
      { term: "TMO", definition: "Tempo Médio Operacional (atendimento + pós-chamada)." },
      { term: "Ocupação", definition: "Fração do tempo logado gasta em chamadas." },
      {
        term: "Bloqueio",
        definition:
          "Quando uma pausa excede o limite+tolerância (ou o login atrasa) e o operador é travado até um supervisor desbloquear.",
      },
    ],
    tips: [
      "Duas abas: Dados do Dia (Índices, Chamadas, Tempos, Jornada + eventos, pausas e bloqueios de hoje) e Histórico.",
      "A aba Histórico tem seletor 7/30/60/90 dias + 4 indicadores (Chamadas total, TMA médio, Tempo Logado, Ocupação média) + 3 gráficos (Volume, Jornada, Produtividade) + Bloqueios no período.",
      "O bloco 'Bloqueios do dia' lista as pausas/logins que estouraram o limite e precisaram de desbloqueio — vazio quando tudo ficou dentro do permitido.",
      "O cabeçalho mostra o status do operador; os números do dia têm lag de ~10 min do processamento. Para o estado ao vivo, use o Monitoramento.",
    ],
    relatedModals: [
      { key: "modal:call-type-records", label: "Chamadas por tipo (clicando na tabela)" },
    ],
  },
  "/call-center/reports/analytic": {
    key: "/call-center/reports/analytic",
    title: "Relatório Analítico — Call Center",
    subtitle: "Chamada a chamada, com gravação",
    overview:
      "Lista cada chamada individualmente (data/hora, operador, ramal, origem/destino, duração, desfecho e tipo), com player e download da gravação quando houver. Use para auditar atendimentos específicos. Para totais por operador, use o Sintético.",
    filters: [
      { label: "Período", description: "Intervalo de datas (máx. 1 mês)." },
      {
        label: "Tipo de chamada",
        description:
          "Filtra pela origem (entrada, entrada em fila, saída, interna).",
      },
      {
        label: "Projeto",
        description: "Restringe a operadores de um projeto.",
      },
      {
        label: "Operador",
        description: "Mostra só as chamadas de um operador específico.",
      },
    ],
    glossary: [
      {
        term: "Analítico",
        definition: "Relatório chamada a chamada (vs. Sintético, totais).",
      },
    ],
    tips: [
      "A coluna Áudio só traz player/download quando a chamada foi gravada (atendidas). Em desenvolvimento o playback fica indisponível; gravação real só em produção.",
      "Use o botão Baixar (no topo) para exportar as chamadas filtradas em planilha (XLSX).",
    ],
  },
  "/call-center/reports/operational": {
    key: "/call-center/reports/operational",
    title: "Relatório Operacional — Call Center",
    subtitle: "Centrado na jornada do operador",
    overview:
      "Foca no tempo de trabalho do operador (jornada), não no volume de chamadas: quanto ficou logado, livre, em pausa, e os índices de produtividade e ocupação. Inclui o operador que ficou logado-ocioso (sem chamadas), que o Sintético omite.",
    filters: [
      { label: "Período", description: "Intervalo de datas analisado." },
      {
        label: "Modo de exibição",
        description:
          "Consolidado = uma linha por operador no período; Por período = uma linha por operador por dia, com subtotal por operador.",
      },
      {
        label: "Projeto",
        description: "Restringe a operadores de um projeto.",
      },
    ],
    cards: [
      {
        label: "Logado",
        description: "Tempo total que o operador ficou logado no sistema.",
      },
      {
        label: "Livre",
        description:
          "Tempo logado sem estar em chamada nem em pausa (ocioso, disponível).",
      },
      {
        label: "Ocupação",
        description: "Fração do tempo logado gasta em chamadas.",
        formula: "Tempo em chamada ÷ tempo logado × 100",
      },
      {
        label: "% Produtivo",
        description:
          "Quanto do tempo foi efetivamente produtivo (atendendo ou em pausa produtiva).",
      },
    ],
    glossary: [
      {
        term: "TMA",
        definition: "Tempo Médio de Atendimento (conversa por chamada).",
      },
      {
        term: "TMO",
        definition: "Tempo Médio Operacional (atendimento + pós-chamada).",
      },
    ],
    tips: [
      "Índices podem aparecer como '—' num dia em que o operador só fez login sem atender (sem base para o cálculo).",
      "Use o botão Baixar (no topo) para exportar o relatório filtrado em planilha (XLSX).",
    ],
  },
  "/call-center/reports/pauses": {
    key: "/call-center/reports/pauses",
    title: "Relatório de Pausas",
    subtitle: "Tempo em pausa por operador e tipo",
    overview:
      "Mostra quanto tempo cada operador passou em cada tipo de pausa no período — útil para acompanhar pausas improdutivas e identificar excessos.",
    filters: [
      { label: "Período", description: "Intervalo de datas analisado." },
      {
        label: "Projeto",
        description: "Restringe a operadores de um projeto.",
      },
      { label: "Pausa", description: "Filtra por um tipo de pausa específico." },
    ],
    glossary: [
      {
        term: "Produtiva",
        definition: "Pausa ligada ao trabalho (conta como produtiva).",
      },
      {
        term: "Improdutiva",
        definition: "Pausa fora da operação (não conta como produtiva).",
      },
    ],
    tips: [
      "Use o botão Baixar (no topo) para exportar o relatório filtrado em planilha (XLSX).",
    ],
  },
  "/call-center/reports/unlocks": {
    key: "/call-center/reports/unlocks",
    title: "Relatório de Desbloqueios",
    subtitle: "Pausas e logins que estouraram o limite",
    overview:
      "Lista os bloqueios gerados quando um operador excedeu o tempo de uma pausa bloqueável (ou atrasou o login) e precisou ser desbloqueado por um supervisor. Mostra quanto tempo foi gasto e o quanto excedeu o permitido.",
    cards: [
      {
        label: "Tempo total",
        description:
          "Tempo total na pausa improdutiva (ou o atraso, no caso de login).",
      },
      {
        label: "Tempo excedido",
        description:
          "Quanto passou do tempo permitido (limite + tolerância) — o excedente que gerou o bloqueio.",
      },
    ],
    filters: [
      { label: "Período", description: "Intervalo de datas analisado." },
      {
        label: "Projeto",
        description: "Restringe a operadores de um projeto.",
      },
      {
        label: "Pausa",
        description:
          "Filtra por tipo de pausa bloqueável; inclui a opção LOGIN (atraso na entrada).",
      },
    ],
    glossary: [
      {
        term: "Tempo permitido",
        definition: "Limite da pausa + tolerância configurados no tipo de pausa.",
      },
      {
        term: "Atraso no login",
        definition:
          "Para bloqueios de login: diferença entre a entrada efetiva e o horário previsto.",
      },
    ],
    tips: [
      "Clique numa linha para ver os detalhes do desbloqueio (limite, tolerância, tempo permitido, momento do bloqueio, desbloqueado em e motivo).",
      "Use o botão Baixar (no topo) para exportar o relatório filtrado em planilha (XLSX).",
    ],
  },
};
