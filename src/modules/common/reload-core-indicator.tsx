/**
 * ReloadCoreIndicator
 *
 * Indicador global "Aplicar Config." na topbar. Aparece só quando há reload
 * pendente (need_reload=true) para quem tem a área `reload` (ADMIN + MANAGER),
 * fora do modo apresentação. Acende em cadastro de ramal/agente/fila/membro
 * (operações críticas e frequentes); o discador aplica sozinho e NÃO acende.
 * Botão laranja (chama atenção) que dispara o reload do core do Asterisk e
 * revalida o status ao concluir.
 *
 * @module modules/common/reload-core-indicator
 */
"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, Tooltip } from "@/components";
import { systemApi } from "@/lib/api/system";
import { toast } from "@/lib/toast";
import {
  useReloadStatus,
  revalidateReloadStatus,
} from "@/hooks/use-reload-status";

export function ReloadCoreIndicator() {
  const { needReload } = useReloadStatus();
  const [reloading, setReloading] = useState(false);

  if (!needReload) return null;

  const handleReload = async () => {
    setReloading(true);
    try {
      const result = await systemApi.reloadCore();
      if (result.error) {
        toast(result.error, "error");
      } else {
        toast("Configuração aplicada com sucesso!", "success");
        await revalidateReloadStatus();
      }
    } catch {
      toast("Erro ao aplicar a configuração.", "error");
    } finally {
      setReloading(false);
    }
  };

  return (
    <Tooltip content="Há alterações pendentes no Asterisk. Clique para aplicar.">
      <Button
        variant="primary"
        size="sm"
        onClick={handleReload}
        disabled={reloading}
        className="gap-2 bg-orange-500 text-white border-transparent shadow-[0_2px_8px_rgba(249,115,22,0.25)] hover:bg-orange-600 hover:shadow-[0_4px_12px_rgba(249,115,22,0.35)] dark:bg-orange-500 dark:hover:bg-orange-600"
      >
        <RefreshCw size={16} className={reloading ? "animate-spin" : ""} />
        {reloading ? "Aplicando..." : "Aplicar Config."}
      </Button>
    </Tooltip>
  );
}
