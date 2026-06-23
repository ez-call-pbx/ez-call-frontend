/**
 * Guards de modo apresentação para ações que não passam pelo mock
 * (ex.: downloads via window.open). Mostra toast e cancela.
 *
 * @module lib/presentation/demo-guards
 */
import { isPresentationActive } from "./gate";
import { toast } from "@/lib/toast";

/** @returns true se a ação foi bloqueada (caller deve abortar). */
export function blockDownloadInDemo(): boolean {
  if (!isPresentationActive()) return false;
  toast("Exportação indisponível no modo apresentação.", "info");
  return true;
}
