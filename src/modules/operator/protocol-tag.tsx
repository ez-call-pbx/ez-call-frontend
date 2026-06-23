/**
 * ProtocolTag
 *
 * Bloco do protocolo da chamada (em destaque): label + número de um lado, botão
 * de copiar para o clipboard do lado oposto. Auto-contido (estado de "copiado" +
 * clipboard internos). Renderizado DENTRO do cabeçalho do modal de tabulação.
 *
 * @module modules/operator/protocol-tag
 */

"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/Button";
import { toast } from "@/lib/toast";

export function ProtocolTag({ protocol }: { protocol: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      // navigator.clipboard exige secure context (HTTPS ou localhost) — cobre
      // dev (localhost:88) e prod (HTTPS). O catch evita erro mudo fora disso.
      await navigator.clipboard.writeText(protocol);
      setCopied(true);
      toast("Protocolo copiado", "success");
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast("Não foi possível copiar o protocolo.", "error");
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-background/70 px-3 py-2">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Protocolo
        </p>
        <p className="font-mono text-xl font-bold leading-tight tracking-wide text-foreground">
          {protocol}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCopy}
        className="shrink-0"
        aria-label="Copiar protocolo"
      >
        {copied ? (
          <Check className="h-4 w-4 text-emerald-500" />
        ) : (
          <Copy className="h-4 w-4" />
        )}
        {copied ? "Copiado" : "Copiar"}
      </Button>
    </div>
  );
}
