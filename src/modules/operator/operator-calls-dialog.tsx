/**
 * OperatorCallsDialog — "Ver todas" as chamadas de hoje (lista completa paginada).
 *
 * Lê o endpoint unificado `/painel-agentes/calls/today` (recebidas + originadas +
 * internas, com flag de discador) e filtra por origem: Todas · Discador · Manuais.
 *
 * @module modules/operator/operator-calls-dialog
 */

"use client";

import { useState } from "react";
import { Dialog, Tabs } from "@/components";
import Pagination from "@/components/Pagination";
import { EmptyState } from "@/modules/common";
import { SkeletonBar } from "@/modules/common/skeleton";
import { useMyCallsToday } from "@/hooks/use-operator-calls";
import type { OperatorCallsOrigin } from "@/types/dialer";
import { OperatorTodayCallRow } from "./operator-call-rows";
import { PhoneOff } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
}

const ORIGIN_TABS: { value: OperatorCallsOrigin; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "dialer", label: "Discador" },
  { value: "manual", label: "Manuais" },
];

export function OperatorCallsDialog({ open, onClose }: Props) {
  const [origin, setOrigin] = useState<OperatorCallsOrigin>("all");
  const [page, setPage] = useState(1);
  const { calls, pagination, isLoading } = useMyCallsToday(origin, page);

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title="Chamadas de hoje"
      maxWidth="2xl"
    >
      <div className="mb-3">
        <Tabs
          variant="pill"
          value={origin}
          onValueChange={(v) => {
            setOrigin(v as OperatorCallsOrigin);
            setPage(1);
          }}
        >
          <Tabs.List className="w-full justify-start">
            {ORIGIN_TABS.map((t) => (
              <Tabs.Trigger key={t.value} value={t.value}>
                {t.label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs>
      </div>
      <div className="space-y-2">
        {isLoading &&
          Array.from({ length: 5 }).map((_, i) => (
            <SkeletonBar key={i} className="h-12 w-full" />
          ))}
        {!isLoading && calls.length === 0 && (
          <EmptyState
            icon={PhoneOff}
            compact
            title="Nenhuma chamada"
            description="Sem chamadas para este filtro hoje."
          />
        )}
        {calls.map((c) => (
          <OperatorTodayCallRow key={c.id} call={c} />
        ))}
      </div>
      {pagination && pagination.totalPages > 1 && (
        <div className="pt-3">
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            alwaysVisible={false}
          />
        </div>
      )}
      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        As chamadas podem levar alguns minutos para aparecer aqui.
      </p>
    </Dialog>
  );
}
