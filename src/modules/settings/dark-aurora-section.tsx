/**
 * DarkAuroraSection
 *
 * Seção "Aparência" das Configurações (admin-only — o caller a envolve em
 * <Can perm="admin">). Toggle da skin Dark Aurora via useDarkAurora().
 * Persiste em localStorage e vale só neste navegador.
 *
 * @module modules/settings/dark-aurora-section
 */

"use client";

import { Switch } from "@/components/Form/Fields";
import { useDarkAurora } from "@/providers/DarkAuroraProvider";

export function DarkAuroraSection() {
  const { enabled, setEnabled } = useDarkAurora();

  return (
    <div className="p-6">
      <div className="grid gap-6 md:grid-cols-[1fr,1.5fr]">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Aparência</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Tema visual do painel. Vale apenas neste navegador.
          </p>
        </div>

        <div className="space-y-4">
          <Switch
            name="dark-aurora"
            label="Dark Aurora"
            helpTip="Visual escuro alternativo (grafite + indigo). Sobrepõe o tema claro/escuro enquanto ligado."
            controlled
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </div>
      </div>
    </div>
  );
}
