/**
 * QueuesEmptyState
 *
 * Prompt central exibido quando nenhuma fila está selecionada. Aponta o
 * usuário para o botão "Opções" do header (renderizado pelo FilterDrawer).
 *
 * @module modules/monitoring/queues/queues-empty-state
 */

"use client";

import { ListFilter } from "lucide-react";

export function QueuesEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
      <ListFilter className="w-10 h-10 text-muted-foreground/60" />
      <p className="text-lg font-medium text-foreground">
        Selecione a(s) fila(s) para monitorar
      </p>
      <p className="text-sm text-muted-foreground max-w-md">
        Clique em <strong className="text-foreground">Opções</strong> no canto
        superior direito para escolher quais filas exibir.
      </p>
    </div>
  );
}
