/**
 * Presentation Mode — bloqueio de mutações
 *
 * Em modo apresentação, ações que mudam estado (pausar, discar, tabular, etc.)
 * não são simuladas: exibem um toast e devolvem um erro controlado, sem tocar
 * no backend. Util compartilhado entre monitoring (admin) e operador.
 *
 * @module lib/presentation/mutations
 */

import type { ApiResponse } from "@/lib/api/base";
import { toast } from "@/lib/toast";

export function blockMutationInDemo<T = void>(action: string): ApiResponse<T> {
  toast(`A ação "${action}" não é simulada em modo apresentação.`, "warning");
  return { error: "[demo] mutation blocked", status: 403 };
}
