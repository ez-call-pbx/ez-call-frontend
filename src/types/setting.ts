/**
 * Tipos do módulo de configurações do sistema.
 *
 * `Setting` representa uma row da tabela `settings` no backend. Schema é
 * fixo (definido em init-db) — usuário só edita `content` via UI.
 *
 * @module types/setting
 */

export type SettingType = "Boolean" | "String" | "Number";

export interface Setting {
  id: number;
  prefix: string;
  name: string;
  /** Sempre string no transporte; tipo real é decodificado pelo `type`. */
  content: string;
  title: string;
  type: SettingType;
  required: boolean;
  description: string;
  /** -1 = sem limite. Aplica-se a `String` apenas. */
  max_length: number;
  position: number;
}

/**
 * Resposta de `GET /system/settings/` — settings agrupadas por `prefix`.
 * Frontend itera nas chaves para montar uma seção visual por prefix.
 */
export type SettingsByPrefix = Record<string, Setting[]>;
