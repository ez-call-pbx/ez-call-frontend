/**
 * SettingsSectionCard
 *
 * Renderiza uma "seção" de Settings (um prefix por seção). Layout em grid
 * 2 colunas inspirado em telas de billing/preferences (Stripe, Linear):
 * coluna esquerda = título + descrição da seção, coluna direita = lista de
 * campos.
 *
 * Cada campo salva de forma **independente** (um `PUT` por campo) — não há
 * mais Salvar/Cancelar de seção, nem salvamento em lote. Um campo inválido
 * (ex.: obrigatório vazio) bloqueia apenas a si mesmo, nunca os irmãos.
 *
 * @module modules/settings/settings-section-card
 */

"use client";

import { toast } from "@/lib/toast";
import { useSettingsActions } from "@/hooks/use-settings";
import type { Setting } from "@/types/setting";
import { resolvePrefixMetadata } from "./prefix-metadata";
import { SettingField } from "./setting-field";

interface Props {
  prefix: string;
  settings: Setting[];
  /**
   * Gate opcional executado antes do save efetivo de UM campo. Permite à
   * view exibir um `Confirm` para prefixes críticos (ex.: `module`).
   * Retornar `false` cancela o save sem efeitos colaterais.
   */
  onBeforeSave?: (prefix: string, setting: Setting) => Promise<boolean> | boolean;
}

export function SettingsSectionCard({ prefix, settings, onBeforeSave }: Props) {
  const { title, description } = resolvePrefixMetadata(prefix);
  const { updateSetting } = useSettingsActions();

  // Persiste UM campo. Lança em erro (o SettingField captura e exibe toast);
  // retorna sem efeito quando o gate (Confirm) é cancelado.
  const handleSave = async (setting: Setting, content: string) => {
    if (onBeforeSave) {
      const ok = await onBeforeSave(prefix, setting);
      if (!ok) return;
    }
    await updateSetting(setting.id, content);
    toast("Configuração salva.", "success");
  };

  return (
    <div className="p-6">
      <div className="grid gap-6 md:grid-cols-[1fr,1.5fr]">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>

        <div className="space-y-4">
          {settings.map((s) => (
            <SettingField key={s.id} setting={s} onSave={handleSave} />
          ))}
        </div>
      </div>
    </div>
  );
}
