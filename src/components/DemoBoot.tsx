/**
 * DemoBoot — reset "fresco por sessão" do build estático de apresentação.
 *
 * Só atua quando isDemoBuild(). A cada nova sessão do navegador (sessionStorage
 * zerado), limpa o token (síncrono → força a tela de login) e os datasets
 * IndexedDB (assíncrono → ensureSeeded re-semeia on demand). No build normal é
 * no-op (retorna null sem efeito).
 *
 * @module components/DemoBoot
 */
"use client";
import { useEffect } from "react";
import { isDemoBuild } from "@/lib/presentation/gate";
import { clearEzcallToken } from "@/lib/api/base";

const SESSION_KEY = "ezcall_demo_session";

export function DemoBoot() {
  useEffect(() => {
    if (!isDemoBuild()) return;
    if (sessionStorage.getItem(SESSION_KEY) === "1") return;
    // Síncrono: garante login a cada nova sessão.
    clearEzcallToken();
    sessionStorage.setItem(SESSION_KEY, "1");
    // Assíncrono: zera edits da sessão anterior.
    import("@/lib/presentation/storage")
      .then((m) => m.clearAllDatasets())
      .catch(() => {});
  }, []);
  return null;
}
