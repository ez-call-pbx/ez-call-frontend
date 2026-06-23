/**
 * Ajudas de modais e formulários (chaves "modal:*").
 * @module help/content/modals
 */
import type { HelpRegistry } from "../schema";

export const modalsHelp: HelpRegistry = {
  "modal:campaign-form": {
    key: "modal:campaign-form",
    title: "Campanha do Discador",
    subtitle: "Criar ou editar uma campanha",
    overview:
      "Define como o discador vai trabalhar uma lista de contatos: o tipo de discagem, qual mailing usar, o ritmo (pacing) e a janela de operação. O comportamento muda bastante conforme o tipo escolhido.",
    fields: [
      {
        label: "Nome",
        description: "Identificação da campanha nas listagens e relatórios.",
        required: true,
      },
      {
        label: "Tipo de discagem",
        description:
          "Preditivo (disca em massa e conecta quem atende a um agente livre), Automático (disca e entrega direto, sem fila) ou URA (atende com áudio/menu, sem agente obrigatório).",
        required: true,
      },
      {
        label: "Mailing",
        description: "A lista de contatos que a campanha vai discar.",
        required: true,
      },
      {
        label: "Chamadas simultâneas (pacing)",
        description:
          "Quantas chamadas a campanha mantém em paralelo. Na URA é obrigatório — sem ele a campanha fica ativa mas não disca.",
      },
      {
        label: "Janela de operação",
        description:
          "Vigência (datas de início/fim) e horário/dias em que a campanha pode discar.",
      },
      {
        label: "Intervalo de retry",
        description:
          "Quanto tempo esperar antes de rediscar um contato que não atendeu.",
      },
    ],
    tips: [
      "Prefixo do tronco e DID de saída NÃO ficam mais aqui — viraram configuração global em Configurações → Discador.",
      "Mudar o intervalo de retry não reagenda contatos já pendentes congelados no horário antigo (só vale para os próximos).",
      "URA com agente: só trava/abre tabulação se quem atende for um agente logado no painel.",
    ],
  },
  "modal:department-form": {
    key: "modal:department-form",
    title: "Departamento",
    subtitle: "Cadastrar ou editar um departamento",
    overview:
      "Um departamento agrupa ramais e serve de recorte nos relatórios e dashboards do PABX.",
    fields: [
      { label: "Nome", description: "Como o departamento aparece nas telas e relatórios.", required: true },
      { label: "Ativo", description: "Desative para ocultar o departamento sem excluí-lo." },
    ],
  },
  "modal:extension-form": {
    key: "modal:extension-form",
    title: "Ramal",
    subtitle: "Cadastrar ou editar um ramal",
    overview:
      "Cada ramal é uma conta SIP que faz e recebe chamadas, vinculada a um departamento.",
    fields: [
      { label: "Nome", description: "Identificação do ramal (ex.: o dono do ramal).", required: true },
      { label: "Ramal", description: "O número do ramal usado para discar e receber.", required: true },
      { label: "Senha", description: "Senha SIP usada pelo aparelho/softphone para registrar." },
      { label: "Account Code", description: "Código de conta interno, usado em rotas e relatórios." },
      { label: "Departamento", description: "Departamento ao qual o ramal pertence." },
      { label: "Email / Telefone / Skype", description: "Dados de contato opcionais, exibidos na lista telefônica." },
    ],
  },
  "modal:project-form": {
    key: "modal:project-form",
    title: "Projeto",
    subtitle: "Cadastrar ou editar um projeto",
    overview:
      "Um projeto agrupa operadores do call center e define quais pausas eles podem usar.",
    fields: [
      { label: "Nome", description: "Como o projeto aparece nas telas e relatórios.", required: true },
      { label: "Pausas", description: "Tipos de pausa liberados para os operadores deste projeto." },
      { label: "Ativo", description: "Desative para ocultar o projeto sem excluí-lo." },
    ],
  },
  "modal:pause-form": {
    key: "modal:pause-form",
    title: "Pausa",
    subtitle: "Cadastrar ou editar um tipo de pausa",
    overview:
      "Define um tipo de pausa que os operadores podem usar. A classificação (produtiva/improdutiva) e os tempos alimentam os relatórios de pausas e desbloqueios.",
    fields: [
      { label: "Nome", description: "Nome da pausa (ex.: Almoço, Feedback).", required: true },
      { label: "Tipo", description: "Produtiva (conta como produção) ou Improdutiva (fora da operação, pode ser bloqueável)." },
      { label: "Limite (minutos)", description: "Tempo máximo permitido na pausa antes de gerar excedente." },
      { label: "Tolerância (minutos)", description: "Folga sobre o limite antes de considerar o tempo excedido." },
      { label: "Projetos", description: "Projetos em que esta pausa fica disponível." },
      { label: "Descrição", description: "Texto opcional explicando a pausa." },
    ],
    tips: [
      "Limite e tolerância são usados para gerar bloqueios — vide o Relatório de Desbloqueios.",
    ],
  },
  "modal:agent-form": {
    key: "modal:agent-form",
    title: "Operador",
    subtitle: "Cadastrar ou editar um operador",
    overview:
      "O operador (agente) atende no painel do call center, usando um ramal e vinculado a um projeto. Aqui você define seus dados, senha de acesso ao painel e as regras de jornada.",
    fields: [
      { label: "Nome", description: "Nome do operador.", required: true },
      { label: "Account Code / CPF / Email", description: "Identificação e contato do operador." },
      { label: "Senha", description: "Senha de acesso ao painel do operador. Ao editar, deixe em branco para manter a senha atual." },
      { label: "Controle de Horário Ativo", description: "Liga as regras de turno (entrada, almoço, pausas) para este operador." },
      { label: "Bloqueio de Login Ativo", description: "Bloqueia o login fora do horário previsto." },
      { label: "Entrada / Almoço / Pausa 1 / Pausa 2", description: "Horários do turno usados pelo controle de horário." },
    ],
    tips: [
      "Ao editar, senha em branco mantém a senha atual — só preencha para trocar.",
      "Para ver o desempenho do operador, use o Resumo do Operador (em Operadores).",
    ],
  },
  "modal:user-form": {
    key: "modal:user-form",
    title: "Usuário",
    subtitle: "Cadastrar ou editar um usuário administrativo",
    overview:
      "Usuários administrativos acessam este painel (não confundir com operadores). O Grupo define o que o usuário pode ver e fazer.",
    fields: [
      { label: "Nome", description: "Nome do usuário.", required: true },
      { label: "Login", description: "Usuário usado para entrar no painel.", required: true },
      { label: "E-mail", description: "E-mail de contato do usuário." },
      { label: "Senha / Confirmar senha", description: "Senha de acesso (mínimo 6 caracteres). Ao editar, em branco mantém a atual." },
      { label: "Grupo", description: "Administrador, Gerente ou Coordenador — define as permissões.", required: true },
      { label: "Projetos / Departamentos", description: "Escopo de atuação do usuário (o que ele enxerga), quando o grupo é restrito." },
    ],
    tips: [
      "O Grupo controla o gating do menu — escolha conforme o nível de acesso desejado.",
    ],
  },
  "modal:queue-members": {
    key: "modal:queue-members",
    title: "Membros da Fila",
    subtitle: "Adicionar ramais/agentes a uma fila",
    overview:
      "Seleciona quem vai atender as chamadas de uma fila. Você pode adicionar agentes do call center e/ou ramais do PABX (conforme os módulos habilitados).",
    fields: [
      { label: "Agentes", description: "Agentes do call center a vincular à fila." },
      { label: "Ramais", description: "Ramais do PABX a vincular à fila." },
    ],
    tips: [
      "Após adicionar, pode ser preciso recarregar a configuração para os membros passarem a receber chamadas.",
    ],
  },
  "modal:processing-logs": {
    key: "modal:processing-logs",
    title: "Logs do Processamento",
    subtitle: "Saúde do pipeline que gera os relatórios",
    overview:
      "Detalha, dia a dia, o pipeline que consolida os dados que alimentam dashboards, resumos e relatórios. Serve para conferir se cada etapa rodou e, se preciso, reprocessar um dia. É uma ferramenta de diagnóstico para administradores.",
    charts: [
      {
        title: "Processamento por dia (gráfico)",
        description:
          "Barras dos últimos ~30 dias com o volume processado por tipo de chamada (inclui URA). Clique numa barra/linha para destacar o dia na tabela.",
      },
      {
        title: "Tabela de processamento (por dia)",
        description:
          "Por dia: Chamadas (total), Analítico, Sintético, SLA e o Status de cada etapa. Use o alternador PBX | Call Center para ver a fonte correspondente.",
      },
      {
        title: "Erros recentes",
        description:
          "Lista os erros do pipeline com selo Ativo/Resolvido — os resolvidos aparecem esmaecidos.",
      },
    ],
    tips: [
      "O botão Reprocessar (dia) refaz a consolidação de um dia FECHADO — o dia de hoje é mantido pelo tick automático e não é reprocessável.",
      "A seção 'Saúde do Processamento' (em Configurações) traz mini-cards de resumo (Noturno, Tick, Erros ativos); este modal é o detalhe completo.",
    ],
  },
  "modal:call-type-records": {
    key: "modal:call-type-records",
    title: "Chamadas por tipo",
    subtitle: "Lista detalhada de um tipo de chamada",
    overview:
      "Abre ao clicar numa linha da tabela 'Por tipo de chamada' (nos resumos). Mostra as chamadas individuais daquele tipo/direção, no escopo e no dia em questão, reaproveitando a mesma tabela dos Registros.",
    fields: [
      { label: "Data/hora", description: "Quando a chamada ocorreu." },
      { label: "Origem / Destino", description: "Números de origem e destino." },
      { label: "Duração", description: "Tempo da chamada." },
      { label: "Desfecho", description: "Resultado (atendida, não atendida, etc.)." },
      { label: "Áudio", description: "Player/download da gravação, quando houver." },
    ],
    tips: [
      "O título do modal indica o tipo · escopo · dia que você está vendo.",
    ],
  },
  "modal:agent-calls": {
    key: "modal:agent-calls",
    title: "Chamadas do agente",
    subtitle: "Chamadas atendidas pelo agente na campanha",
    overview:
      "Abre ao clicar num agente na aba Agentes do detalhe da campanha. Lista as chamadas atendidas por aquele agente na campanha (paginado).",
    fields: [
      { label: "Data/hora", description: "Quando a chamada foi atendida." },
      { label: "Lead", description: "O contato discado." },
      { label: "Telefone", description: "Número discado." },
      { label: "Duração", description: "Tempo da chamada." },
      { label: "Desfecho", description: "Resultado/tabulação da chamada." },
    ],
  },
  "modal:lead-detail": {
    key: "modal:lead-detail",
    title: "Detalhe do Lead (Lead 360)",
    subtitle: "Tudo sobre um contato da campanha",
    overview:
      "Abre ao clicar num lead na aba Leads do detalhe da campanha. Painel lateral com duas abas: Dados (identificação, os campos da campanha — com a origem importado × preenchido por agente — e a última tabulação) e Histórico (linha do tempo das tentativas e retornos do contato).",
    tips: [
      "A aba Histórico é imutável (registro de auditoria) e inclui o player da gravação de cada tentativa atendida, quando houver.",
    ],
  },
  "modal:operator-tabulation": {
    key: "modal:operator-tabulation",
    title: "Tabular Chamada",
    subtitle: "Registrar o desfecho de uma chamada do discador",
    overview:
      "Abre ao atender uma chamada do discador (ou ao clicar numa pendência/agendada). Você registra o resultado do contato e, se marcar um retorno, agenda o callback. Mostra também o histórico daquele contato ao lado.",
    fields: [
      { label: "Desfecho", description: "O resultado do contato (atendeu, não atendeu, agendar retorno, etc.).", required: true },
      { label: "Campos da campanha", description: "Campos dinâmicos definidos na campanha (quando houver)." },
      { label: "Observação", description: "Anotação livre sobre o contato." },
      { label: "Data / Horário (retorno)", description: "Quando marcar um retorno (callback), a data e o horário são obrigatórios." },
    ],
    tips: [
      "Enquanto houver uma tabulação pendente, você fica travado em 'só tabular' — não consegue despausar, receber nem deslogar até concluir.",
      "Ao lado dos campos há o histórico do contato (tentativas e retornos anteriores).",
    ],
  },
  "modal:operator-calls": {
    key: "modal:operator-calls",
    title: "Minhas Chamadas",
    subtitle: "Lista completa das suas chamadas de hoje",
    overview:
      "Abre pelo 'Ver todas' do rail. Lista todas as suas chamadas do dia, com filtro por origem (Todas · Discador · Manuais). Pendências do discador aparecem destacadas para tabular.",
    tips: [
      "Use o filtro Todas/Discador/Manuais para separar as chamadas do discador das que você fez/recebeu manualmente.",
    ],
  },
};
