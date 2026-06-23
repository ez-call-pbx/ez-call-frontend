/**
 * Tipos do conteúdo da Central de Ajuda Contextual.
 *
 * Cada tela/modal é um `HelpEntry`. Só `overview` é obrigatório — o renderer
 * exibe apenas as seções presentes.
 *
 * @module help/schema
 */

/** URL da Central de Ajuda externa (fallback no rodapé do SlideOver). */
export const HELP_EXTERNAL_URL =
  "https://apps.ezsoft.com.br/ezcall/central-ajuda/";

export interface HelpCardDoc {
  /** Rótulo exato do card como aparece na tela. Ex.: "% Logado". */
  label: string;
  /** O que o card significa, em linguagem do usuário. */
  description: string;
  /** Opcional: como o valor é calculado. */
  formula?: string;
}

export interface HelpChartDoc {
  title: string;
  description: string;
  /** O que cada série/cor representa. */
  series?: { label: string; meaning: string }[];
}

export interface HelpFilterDoc {
  label: string;
  description: string;
}

export interface HelpFieldDoc {
  label: string;
  description: string;
  required?: boolean;
}

export interface HelpGlossaryTerm {
  term: string;
  definition: string;
}

export interface HelpRelatedModal {
  /** Chave de outro HelpEntry, tipicamente "modal:*". */
  key: string;
  label: string;
}

export interface HelpEntry {
  /** Chave canônica. Ex.: "/call-center/projects/[id]/summary" | "modal:campaign-form". */
  key: string;
  title: string;
  subtitle?: string;
  /** OBRIGATÓRIO — o que é a tela/modal e para que serve. Pode ter `\n`. */
  overview: string;
  cards?: HelpCardDoc[];
  charts?: HelpChartDoc[];
  filters?: HelpFilterDoc[];
  fields?: HelpFieldDoc[];
  glossary?: HelpGlossaryTerm[];
  tips?: string[];
  relatedModals?: HelpRelatedModal[];
  externalUrl?: string;
}

export type HelpRegistry = Record<string, HelpEntry>;
