/**
 * KpiToggleButton + useKpiVisibility
 *
 * Toggle compartilhado pelos painéis de monitoramento (Agentes, Filas,
 * Ramais) para exibir/ocultar o KpiStrip do header.
 *
 * - Estado persiste em localStorage com chave própria por painel
 *   (`monitoring:kpi:<panelKey>`), permitindo preferência independente.
 * - Default: visível (`true`) na primeira visita.
 *
 * @module modules/monitoring/_shared/kpi-toggle-button
 */

"use client";

import { useCallback, useEffect, useState } from "react";
import { PanelTopClose, PanelTopOpen } from "lucide-react";
import { Button } from "@/components/Button";
import { Tooltip } from "@/components/Tooltip";

const STORAGE_PREFIX = "monitoring:kpi:";

/**
 * Hook que retorna `[visible, toggle]` para o KpiStrip do painel.
 * Hidrata do localStorage na montagem e persiste a cada mudança.
 */
export function useKpiVisibility(panelKey: string): [boolean, () => void] {
  const storageKey = `${STORAGE_PREFIX}${panelKey}`;
  // Default true (KPIs visíveis na primeira visita)
  const [visible, setVisible] = useState<boolean>(true);

  // Hidrata uma vez no mount (evita mismatch SSR/CSR)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stored = localStorage.getItem(storageKey);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hidratação SSR→CSR a partir de localStorage
    if (stored === "false") setVisible(false);
    else if (stored === "true") setVisible(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persiste a cada mudança
  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(storageKey, String(visible));
  }, [storageKey, visible]);

  const toggle = useCallback(() => setVisible((v) => !v), []);
  return [visible, toggle];
}

interface KpiToggleButtonProps {
  visible: boolean;
  onToggle: () => void;
}

export function KpiToggleButton({ visible, onToggle }: KpiToggleButtonProps) {
  return (
    <Tooltip
      content={visible ? "Ocultar indicadores" : "Mostrar indicadores"}
    >
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={onToggle}
        aria-label={visible ? "Ocultar indicadores" : "Mostrar indicadores"}
        aria-pressed={visible}
      >
        {visible ? (
          <PanelTopClose size={18} />
        ) : (
          <PanelTopOpen size={18} />
        )}
      </Button>
    </Tooltip>
  );
}
