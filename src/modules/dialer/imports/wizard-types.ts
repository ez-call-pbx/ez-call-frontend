/**
 * Tipos compartilhados entre os steps do Import Wizard (criação unificada de mailing).
 *
 * O estado vive no CLIENTE até o finalize:
 *   Step 1 (Upload):   listName + file → POST /dialer/uploads (temp) → uploadToken + columns + previewRows
 *   Step 2 (Preview):  renderiza de columns/previewRows (sem chamada)
 *   Step 3 (Mapping):  usuário mapeia → "Criar mailing" = POST /campaigns/{id}/imports (cria tudo) → importId
 *   Step 4 (Activate): importId → polling status → POST activate
 *
 * @module modules/dialer/imports/wizard-types
 */

import type { ImportMappingColumn } from "@/types/dialer";

export type WizardStep = "upload" | "preview" | "mapping" | "activate";

export interface WizardState {
  /** Nome da nova lista (sempre cria lista nova: 1 import = 1 lista). */
  listName: string;
  /** Arquivo escolhido (antes do upload temporário). */
  file: File | null;
  /** Token do upload temporário (devolvido por POST /dialer/uploads). */
  uploadToken: string | null;
  /** Nome original do arquivo (eco do upload). */
  filename: string;
  /** Colunas detectadas (header) — alimenta o mapping. */
  columns: string[];
  /** Primeiras linhas (preview), keyadas por nome de coluna. */
  previewRows: Record<string, string>[];
  /** Total de linhas do arquivo (informativo). */
  totalRows: number;
  /** Preenchido APÓS o finalize. */
  importId: number | null;
  /** Mapeamento configurado pelo usuário. */
  mapping: ImportMappingColumn[];
}

export const wizardInitialState: WizardState = {
  listName: "",
  file: null,
  uploadToken: null,
  filename: "",
  columns: [],
  previewRows: [],
  totalRows: 0,
  importId: null,
  mapping: [],
};
