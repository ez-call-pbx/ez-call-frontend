/**
 * Ajudas de Configurações e Usuários.
 * @module help/content/settings
 */
import type { HelpRegistry } from "../schema";

export const settingsHelp: HelpRegistry = {
  "/settings": {
    key: "/settings",
    title: "Configurações",
    subtitle: "Ajustes gerais do sistema",
    overview:
      "Central de configurações, dividida em seções. A edição é por campo: clique no lápis do campo, ajuste e confirme — cada campo é salvo individualmente (um erro num campo não bloqueia os outros).",
    glossary: [
      {
        term: "Módulo",
        definition:
          "Funcionalidade do sistema (PABX, Call Center, Filas, Discador) que pode ser ligada/desligada — controla o que aparece no menu.",
      },
      {
        term: "Prefixo do tronco",
        definition:
          "Dígitos discados antes do número para sair pelo tronco (rota de saída).",
      },
      {
        term: "DID",
        definition:
          "Número que aparece como origem nas chamadas de saída (identificação externa).",
      },
    ],
    tips: [
      "Seção Módulos: liga/desliga PABX, Call Center, Filas e Discador (reflete no menu lateral).",
      "Seção Discador: configurações técnicas globais — prefixo do tronco, DID de saída e o tempo mínimo de atendimento da URA (descarta atendimento falso da operadora).",
      "Seção Pausas: parâmetros gerais ligados a pausas/bloqueios.",
      "Seção Saúde do Processamento (para administradores): mini-cards (Noturno, Tick, Erros ativos) com o status do pipeline que gera os relatórios; abra 'Logs do processamento' para o detalhe dia a dia e para reprocessar um dia.",
    ],
    relatedModals: [
      { key: "modal:processing-logs", label: "Logs do processamento" },
    ],
  },
  "/users": {
    key: "/users",
    title: "Usuários",
    subtitle: "Quem acessa o painel administrativo",
    overview:
      "Cadastro dos usuários administrativos (gestores/supervisores que acessam este painel — não confundir com operadores, que ficam em Call Center). Cada usuário pertence a um Grupo, que define o que ele pode ver e fazer.",
    filters: [
      { label: "Busca", description: "Filtra usuários por nome, usuário ou e-mail." },
    ],
    glossary: [
      {
        term: "Administrador",
        definition: "Acesso total ao sistema e às configurações.",
      },
      {
        term: "Gerente",
        definition: "Gestão ampla da operação (sem o controle total do administrador).",
      },
      {
        term: "Coordenador",
        definition: "Gestão restrita ao seu escopo (projetos/departamentos atribuídos).",
      },
    ],
    tips: [
      "O Grupo controla o gating do menu — o usuário só vê os módulos/telas que seu grupo permite.",
      "A senha tem no mínimo 6 caracteres.",
    ],
    relatedModals: [
      { key: "modal:user-form", label: "Cadastrar / editar usuário" },
    ],
  },
};
