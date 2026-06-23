/**
 * QueueCard
 *
 * Card de fila com layout responsivo: header (id + nome), 2 seções
 * lado-a-lado (Membros 2/3 / Chamadas em espera 1/3 em desktop).
 *
 * Composição dos dados (ver MONITORING_RULES seção Filas):
 *  - Members → `GET /queues/{id}/members/list/` (HTTP estático)
 *  - Estado dinâmico → `queuesState` do WS (status, calls, DND, idle)
 *  - Waiting calls → `queuesState.waitingEntries` filtrado por queueId
 *
 * Cada card monta seu próprio fetch — o número de cards é limitado a 5
 * pelo MultiSelect, então N requests não é problema (SWR dedupe).
 *
 * @module modules/monitoring/queues/queue-card
 */

"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Coffee } from "lucide-react";
import { DataTable } from "@/components";
import { DialerQueueBadge } from "@/modules/common";
import { swrFetcher } from "@/lib/swr";
import type { QueuesMonitoringState } from "@/hooks/use-monitoring";
import type {
  AgentStatusAlias,
  QueueMemberMonitoring,
  WaitingCall,
} from "@/types/monitoring";
import { WaitingCallRow } from "./waiting-call-row";
import { QueueMemberRow } from "./queue-member-row";
import { deriveQueueMemberStatus } from "./queue-member-utils";
import { statusOrder } from "../_shared/status-order";

/**
 * Shape do endpoint `/queues/{id}/members/list/`. Por convenção do
 * projeto, endpoints `/list/` devolvem só `{value, label}` (mesmo
 * pattern de `/queues/list/`, `/pbx/departments/list/`). Estado
 * dinâmico vem do WS (`queueExtensionStatus`, `extensionsCalls`, etc).
 */
interface RawQueueMember {
  value: string;
  label: string;
}

interface Props {
  queueId: string;
  queueLabel: string;
  /** Fila-suporte do discador (sintética `9000*`) — exibe badge "Discador". */
  isDialer?: boolean;
  /** Nome da campanha dona da fila (tooltip do badge). */
  campaignName?: string | null;
  queuesState: QueuesMonitoringState;
  /** Switch "Considerar ociosos" do FilterDrawer. */
  idleEnabled: boolean;
  /** Threshold em minutos para considerar member como ocioso. */
  idleMinutes: number;
  /** Filtro: esconder membros offline/unavailable. */
  showOfflineMembers?: boolean;
  /** Filtro: esconder membros do tipo agente. */
  showAgents?: boolean;
  /** Filtro: esconder membros do tipo ramal. */
  showExtensions?: boolean;
  /** Click em membro abre o AgentProfileSheet. */
  onMemberClick?: (extension: string) => void;
  /** Sets memoizados pelo painel. */
  loggedSet: Set<number>;
  dndSet: Set<number>;
}

type SortState = { sortBy: string; sortOrder: "ASC" | "DESC" };

/**
 * Compara membros para sort. Recebe `statusByExt` pré-computado
 * (slug por ramal) — evita recomputar a cascata N log N vezes durante
 * o sort. Sem premissa agent-first: members de fila são device-first
 * (ver `deriveQueueMemberStatus`).
 */
function compareMember(
  m: QueueMemberMonitoring,
  key: string,
  statusByExt: Map<string, string>,
  loggedSet: Set<number>,
  dndSet: Set<number>,
): string | number {
  const num = parseInt(m.extension);
  switch (key) {
    case "type":
      return m.isAgent === false ? 1 : 0; // Agente antes
    case "extension":
      return Number.isFinite(num) ? num : 0;
    case "name":
      return m.name?.toLowerCase() ?? "";
    case "dnd":
      return dndSet.has(num) ? 0 : 1;
    case "logged":
      return loggedSet.has(num) ? 0 : 1;
    case "status":
      return statusOrder(
        (statusByExt.get(m.extension) ?? "indisponivel") as AgentStatusAlias,
      );
    default:
      return "";
  }
}

export function QueueCard({
  queueId,
  queueLabel,
  isDialer = false,
  campaignName,
  queuesState,
  idleEnabled,
  idleMinutes,
  showOfflineMembers = true,
  showAgents = true,
  showExtensions = true,
  onMemberClick,
  loggedSet,
  dndSet,
}: Props) {
  // Members estáticos da fila vêm de HTTP; SWR deduplica entre cards e
  // re-fetch periódico fica desligado (apenas mount).
  const { data: rawMembers = [] } = useSWR<RawQueueMember[]>(
    `/queues/${queueId}/members/list/`,
    swrFetcher,
  );

  // Set de ramais que são "agentes" (têm vínculo com user) — vem do WS.
  const agentsExtSet = useMemo(
    () => new Set(queuesState.agentsExtensions.map(String)),
    [queuesState.agentsExtensions],
  );

  // Set de ramais com unlock-request pendente (lista pequena, mas vira
  // O(1) na verificação por linha). Sinaliza visualmente no QueueMemberRow.
  const unlockRequestSet = useMemo(
    () => new Set(queuesState.unlockedRequests),
    [queuesState.unlockedRequests],
  );

  // Converte members raw `{value, label}` → shape consumido pela row.
  // Estado dinâmico (status SIP, paused, calls_taken) vem do WS pelo
  // `queuesState.queueExtensionStatus[queueId][ext]` — não vem do HTTP.
  //
  // Filtra entries sem `value` válido — backend ocasionalmente devolve
  // members malformados, e sem esse guard `String(undefined)` produz a
  // string literal `"undefined"`, fazendo todos os keys colidirem na
  // tabela (warning React "two children with same key"). Defende também
  // contra duplicatas por extension (mesmo ramal em múltiplos entries).
  const queueStatusByExtRaw = queuesState.queueExtensionStatus[queueId];
  const members: QueueMemberMonitoring[] = useMemo(() => {
    const queueStatusByExt = queueStatusByExtRaw ?? {};
    const seen = new Set<string>();
    const out: QueueMemberMonitoring[] = [];
    for (const m of rawMembers) {
      if (m == null || m.value == null || m.value === "") continue;
      const ext = String(m.value);
      if (seen.has(ext)) continue;
      seen.add(ext);
      const sipCode = queueStatusByExt[ext];
      out.push({
        extension: ext,
        name: m.label ?? `Ramal ${ext}`,
        // 5 = UNAVAILABLE → state "unavailable" para o filtro showOfflineMembers
        state: sipCode === 5 ? "unavailable" : "available",
        paused: false, // backend não envia paused via /list/; row deriva via eventStatus
        calls_taken: 0,
        isAgent: agentsExtSet.has(ext),
      });
    }
    return out;
  }, [rawMembers, agentsExtSet, queueStatusByExtRaw]);

  // Waiting calls da fila — server entrega `entries[queueId]` direto;
  // basta pegar pelo queueId e converter o shape do WaitingEntry para
  // o shape consumido por `<WaitingCallRow>` (`WaitingCall`).
  const waitingCalls: WaitingCall[] = useMemo(() => {
    const list = queuesState.waitingByQueue[queueId] ?? [];
    return list.map((e, idx) => ({
      channel: `${queueId}-${idx}`, // backend não envia channel; usa idx como key
      wait: Number(e.duration) || 0,
      position: Number(e.position) || idx + 1,
      caller_id: e.calleridnum,
    }));
  }, [queuesState.waitingByQueue, queueId]);

  // Sort state local — cada card ordena independente.
  const [sort, setSort] = useState<SortState>({
    sortBy: "status",
    sortOrder: "ASC",
  });

  // Pré-computa status derivado por ramal — evita re-rodar a cascata N log N
  // vezes no sort. Cada member é resolvido 1 vez e reaproveitado em sort e render.
  const derivedByExt = useMemo(() => {
    const map = new Map<string, ReturnType<typeof deriveQueueMemberStatus>>();
    for (const m of members) {
      map.set(
        m.extension,
        deriveQueueMemberStatus({
          ext: m.extension,
          queueExtensionStatusForQueue:
            queuesState.queueExtensionStatus[queueId],
          queueExtensionsCalls: queuesState.queueExtensionsCalls,
          eventStatus: queuesState.eventStatus,
          dndSet,
          idleEnabled,
          idleMinutes,
          idleSeconds: queuesState.idlesAgents[m.extension],
        }),
      );
    }
    return map;
  }, [
    members,
    queueId,
    queuesState.queueExtensionStatus,
    queuesState.queueExtensionsCalls,
    queuesState.eventStatus,
    queuesState.idlesAgents,
    idleEnabled,
    idleMinutes,
    dndSet,
  ]);

  const statusByExt = useMemo(() => {
    const map = new Map<string, AgentStatusAlias>();
    for (const [ext, d] of derivedByExt) map.set(ext, d.status);
    return map;
  }, [derivedByExt]);

  const visibleMembers = useMemo(() => {
    const filtered = members.filter((m) => {
      if (!showOfflineMembers && m.state === "unavailable") return false;
      if (!showAgents && m.isAgent === true) return false;
      if (!showExtensions && m.isAgent === false) return false;
      return true;
    });
    const out = [...filtered].sort((a, b) => {
      const va = compareMember(a, sort.sortBy, statusByExt, loggedSet, dndSet);
      const vb = compareMember(b, sort.sortBy, statusByExt, loggedSet, dndSet);
      let cmp: number;
      if (typeof va === "number" && typeof vb === "number") {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), "pt-BR");
      }
      return sort.sortOrder === "ASC" ? cmp : -cmp;
    });
    return out;
  }, [
    members,
    showOfflineMembers,
    showAgents,
    showExtensions,
    sort,
    statusByExt,
    loggedSet,
    dndSet,
  ]);

  const handleSort = (sortBy: string, sortOrder: "ASC" | "DESC") => {
    setSort({ sortBy, sortOrder });
  };

  const waitingCount = waitingCalls.length;
  const hasWaiting = waitingCount > 0;

  return (
    <article className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="flex flex-col lg:flex-row">
        {/* Membros — 2/3 em desktop */}
        <section className="lg:w-2/3 lg:border-r border-border">
          <header className="px-4 py-3 border-b border-border bg-muted/40 flex items-center justify-between gap-2 min-h-[55px]">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="text-lg font-bold text-foreground tracking-tight truncate">
                {queueLabel}
              </h3>
              <span className="text-sm font-normal text-muted-foreground shrink-0">
                {queueId}
              </span>
              {isDialer && <DialerQueueBadge campaignName={campaignName} />}
            </div>
            <span
              className="inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-muted text-foreground text-xs font-semibold shrink-0"
              title="Membros visíveis"
            >
              {visibleMembers.length}
            </span>
          </header>
          <div className="p-3">
            {visibleMembers.length === 0 ? (
              <div className="text-xs text-muted-foreground p-4 text-center">
                Sem membros para os filtros atuais
              </div>
            ) : (
              <DataTable.Root>
                <DataTable.Header>
                  <DataTable.HeaderRow>
                    <DataTable.HeaderCell
                      sortable
                      sortKey="type"
                      currentSort={sort}
                      onSort={handleSort}
                      className="[&>div]:justify-center"
                    >
                      T
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      sortable
                      sortKey="extension"
                      currentSort={sort}
                      onSort={handleSort}
                      className="[&>div]:justify-center"
                    >
                      Ramal
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      sortable
                      sortKey="name"
                      currentSort={sort}
                      onSort={handleSort}
                    >
                      Nome
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      sortable
                      sortKey="dnd"
                      currentSort={sort}
                      onSort={handleSort}
                      className="[&>div]:justify-center"
                    >
                      DND
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      sortable
                      sortKey="logged"
                      currentSort={sort}
                      onSort={handleSort}
                      className="[&>div]:justify-center"
                    >
                      Logado
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell
                      sortable
                      sortKey="status"
                      currentSort={sort}
                      onSort={handleSort}
                    >
                      Status
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell align="right">
                      Tempo
                    </DataTable.HeaderCell>
                    <DataTable.HeaderCell className="[&>div]:justify-center">
                      Número
                    </DataTable.HeaderCell>
                  </DataTable.HeaderRow>
                </DataTable.Header>
                <DataTable.Body>
                  {visibleMembers.map((m) => {
                    const num = parseInt(m.extension);
                    const derived = derivedByExt.get(m.extension) ?? {
                      status: "indisponivel" as AgentStatusAlias,
                    };
                    return (
                      <QueueMemberRow
                        key={m.extension}
                        member={m}
                        derived={derived}
                        calls={queuesState.queueExtensionsCalls[m.extension]}
                        idle={queuesState.idlesAgents[m.extension]}
                        logged={loggedSet.has(num)}
                        dnd={dndSet.has(num)}
                        dndReason={queuesState.extensionDndTypes[num]}
                        unlockRequest={unlockRequestSet.has(num)}
                        onClick={onMemberClick}
                      />
                    );
                  })}
                </DataTable.Body>
              </DataTable.Root>
            )}
          </div>
        </section>

        {/* Chamadas em espera — 1/3 em desktop */}
        <section className="lg:w-1/3 flex flex-col">
          <header className="px-4 py-3 border-b border-border bg-muted/40 flex items-center justify-between gap-2 min-h-[55px]">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Chamadas em espera
            </p>
            <span
              className={
                hasWaiting
                  ? "inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-red-500 text-white text-xs font-semibold shrink-0 dark:bg-red-600"
                  : "inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-muted text-muted-foreground text-xs font-semibold shrink-0"
              }
            >
              {waitingCount}
            </span>
          </header>
          <div className="p-3 space-y-1 flex-1 flex flex-col">
            {waitingCalls.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground/60">
                <Coffee className="h-6 w-6" strokeWidth={1.5} aria-hidden />
                <p className="text-xs">Nenhuma chamada aguardando</p>
              </div>
            ) : (
              waitingCalls.map((c, i) => (
                <WaitingCallRow key={`${c.channel}-${i}`} call={c} />
              ))
            )}
          </div>
        </section>
      </div>
    </article>
  );
}
