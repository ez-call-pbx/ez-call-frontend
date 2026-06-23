/**
 * Settings View
 *
 * Configurações do sistema agrupadas por `prefix`. Schema vem do backend
 * (tabela `settings` em ezcall). Apenas o `content` é editável — schema
 * é hardcoded em init-db, gerenciado pelos devs.
 *
 * Layout: max-w-4xl centralizado, uma Section por prefix com divisor
 * `border-t`. Inspiração visual em telas de billing (Stripe/Linear).
 *
 * Settings de prefix `module` são feature flags — toggle dispara `Confirm`
 * antes de salvar, porque desligar um módulo esconde a aba para todos.
 *
 * @module views/Settings
 */

"use client";

import { useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Confirm, Card, Can } from "@/components";
import { SkeletonBar } from "@/modules/common/skeleton";
import { useSettings } from "@/hooks/use-settings";
import {
  sortPrefixes,
  SettingsSectionCard,
  ProcessingHealthSection,
  DarkAuroraSection,
} from "@/modules/settings";
import type { Setting } from "@/types/setting";

interface PendingConfirm {
  prefix: string;
  setting: Setting;
}

export default function Settings() {
  const { settings, isLoading, error } = useSettings();
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null,
  );
  // Guarda a Promise pendente para que `onBeforeSave` espere o usuário.
  const confirmResolveRef = useRef<((ok: boolean) => void) | null>(null);

  const orderedPrefixes = useMemo(() => {
    if (!settings) return [];
    return sortPrefixes(Object.keys(settings));
  }, [settings]);

  const handleBeforeSave = async (
    prefix: string,
    setting: Setting,
  ): Promise<boolean> => {
    if (prefix !== "module") return true;
    return new Promise<boolean>((resolve) => {
      confirmResolveRef.current = resolve;
      setPendingConfirm({ prefix, setting });
    });
  };

  const closeConfirm = (ok: boolean) => {
    confirmResolveRef.current?.(ok);
    confirmResolveRef.current = null;
    setPendingConfirm(null);
  };

  return (
    <>
      <PageHeader title="Configurações do sistema" />

      <div className="max-w-4xl mx-auto">
        {isLoading && (
          <div className="space-y-4 py-6">
            <SkeletonBar className="h-6 w-40" />
            <SkeletonBar className="h-32 w-full" />
            <SkeletonBar className="h-32 w-full" />
          </div>
        )}

        {error && !isLoading && (
          <p className="my-6 text-sm text-destructive">
            Não foi possível carregar as configurações. Tente recarregar a
            página.
          </p>
        )}

        {!isLoading && !error && settings && (
          <Card className="space-y-8">
            {orderedPrefixes.map((prefix, idx) => (
              <div key={prefix}>
                {idx > 0 && (
                  <div className="border-t border-border mb-8" aria-hidden />
                )}
                <SettingsSectionCard
                  prefix={prefix}
                  settings={settings[prefix]}
                  onBeforeSave={handleBeforeSave}
                />
              </div>
            ))}
            <Can perm="admin">
              <div className="border-t border-border mb-8" aria-hidden />
              <DarkAuroraSection />
            </Can>
            <Can perm="admin">
              <div className="border-t border-border mb-8" aria-hidden />
              <ProcessingHealthSection />
            </Can>
          </Card>
        )}
      </div>

      <Confirm
        open={pendingConfirm !== null}
        onClose={() => closeConfirm(false)}
        onConfirm={() => closeConfirm(true)}
        title="Alterar módulos do sistema?"
        message={
          pendingConfirm
            ? `Você está alterando "${pendingConfirm.setting.title}". Desligar um módulo esconde a aba correspondente para todos os usuários após o próximo login. Confirmar?`
            : ""
        }
        confirmText="Confirmar"
        cancelText="Cancelar"
      />
    </>
  );
}
