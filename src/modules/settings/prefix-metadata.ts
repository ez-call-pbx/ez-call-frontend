/**
 * Metadados visuais por `prefix` de Setting.
 *
 * Cada prefix vindo do backend ganha um título e descrição na coluna
 * esquerda do Card de seção. Prefix sem entrada aqui cai no fallback
 * (capitalize do prefix + descrição vazia), garantindo que o backend
 * pode adicionar prefixes novos sem quebrar a UI.
 *
 * @module modules/settings/prefix-metadata
 */

export interface PrefixMetadata {
  title: string;
  description: string;
}

export const PREFIX_METADATA: Record<string, PrefixMetadata> = {
  module: {
    title: "Módulos",
    description:
      "Ative ou desative áreas do sistema. Desligar um módulo esconde a aba correspondente para todos os usuários após o próximo login.",
  },
  general: {
    title: "Geral",
    description:
      "Identidade e configurações gerais que aparecem para todos os usuários da plataforma.",
  },
  pause: {
    title: "Pausas",
    description:
      "Valores padrão sugeridos ao cadastrar novas pausas no Call Center.",
  },
  dialer: {
    title: "Discador",
    description:
      "Configurações técnicas de discagem (tronco/operadora) usadas pelo discador automático. Afetam todas as campanhas URA; a URA não disca enquanto o prefixo estiver vazio.",
  },
  pbx: {
    title: "PBX",
    description:
      "Parâmetros técnicos de provisionamento de ramais no Asterisk (contexto, account code, senha padrão). Alterar com cuidado — afeta o cadastro de novos ramais.",
  },
  callcenter: {
    title: "Call Center",
    description:
      "Parâmetros de operação do Call Center: contexto de discagem dos agentes e tempo de ociosidade do monitoramento.",
  },
};

/** Resolve metadata com fallback estável para prefixes desconhecidos. */
export function resolvePrefixMetadata(prefix: string): PrefixMetadata {
  const known = PREFIX_METADATA[prefix];
  if (known) return known;
  return {
    title: prefix.charAt(0).toUpperCase() + prefix.slice(1),
    description: "",
  };
}

/**
 * Ordem visual dos prefixes na tela. Prefixes não listados aqui aparecem
 * depois, em ordem alfabética. Mantemos `module` no topo porque é a
 * decisão de maior impacto (esconde áreas inteiras).
 */
export const PREFIX_ORDER: string[] = ["module", "general", "pause", "callcenter", "pbx", "dialer"];

export function sortPrefixes(prefixes: string[]): string[] {
  return [...prefixes].sort((a, b) => {
    const ai = PREFIX_ORDER.indexOf(a);
    const bi = PREFIX_ORDER.indexOf(b);
    if (ai === -1 && bi === -1) return a.localeCompare(b);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
}
