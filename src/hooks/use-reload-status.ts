/**
 * useReloadStatus
 *
 * Lê o flag need_reload do Asterisk (admin.need_reload) via SWR com polling
 * leve. Só busca quando o usuário tem a área `reload` (ADMIN + MANAGER —
 * coordenador não mexe em cadastros, então não vê o botão; o discador aplica
 * sozinho via reloadCore, não acende o flag) e fora do modo apresentação.
 * Usado pelo indicador global da topbar.
 *
 * @module hooks/use-reload-status
 */
import useSWR, { mutate } from "swr";
import { systemApi } from "@/lib/api/system";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { isPresentationActive } from "@/lib/presentation/gate";

/** Chave SWR estável compartilhada pelo indicador e pelo Dashboard. */
export const RELOAD_STATUS_KEY = "system-reload-status";

/** Revalida o status imediatamente (chamar após uma mutação de config). */
export function revalidateReloadStatus() {
  return mutate(RELOAD_STATUS_KEY);
}

export function useReloadStatus() {
  const { hasPermission } = useAdminAuth();
  const enabled = hasPermission(PERMISSIONS.RELOAD) && !isPresentationActive();

  const { data } = useSWR(
    enabled ? RELOAD_STATUS_KEY : null,
    () => systemApi.getReloadStatus(),
    { refreshInterval: 25000, revalidateOnFocus: true },
  );

  return { needReload: data?.need_reload ?? false };
}
