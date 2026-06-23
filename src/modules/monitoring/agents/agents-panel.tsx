/**
 * AgentsPanel
 *
 * Painel `/monitoring/agents` — 5 KPIs no header + DataTable densa.
 * Filtros via FilterDrawer (drawer dispara via seu próprio botão trigger).
 *
 * @module modules/monitoring/agents/agents-panel
 */

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { Users, Coffee, PhoneCall, Activity } from "lucide-react";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/swr";
import { usePreference } from "@/lib/preferences";
import { PanelHeader } from "../_shared/panel-header";
import { KpiStrip } from "../_shared/kpi-strip";
import { LiveTickProvider } from "../_shared/live-timer-context";
import { statusOrder } from "../_shared/status-order";
import { KpiToggleButton } from "../_shared/kpi-toggle-button";
import { FullscreenButton } from "../_shared/fullscreen-button";
import { AgentTable, type AgentRow } from "./agent-table";
import { AgentProfileSheet } from "./agent-profile-sheet";
import {
  AgentOptionsSheet,
  DEFAULT_AGENT_FILTERS,
  type AgentFilters,
} from "./agent-options-sheet";
import { deriveAgentKpis } from "./agent-kpi-derive";
import { deriveAgentStatus } from "./agent-utils";
import { ActionBar } from "@/components";

interface AgentActiveRow {
  /** PK da tabela `agents` — usada em endpoints `/callcenter/events/*`. */
  id: number;
  extension: string;
  name: string;
  project_id?: number | string | null;
  project_name?: string | null;
  shift?: string | null;
  email?: string | null;
}

function countActiveFilters(f: AgentFilters): number {
  let n = 0;
  if (f.search) n += 1;
  if (f.shift && f.shift !== "ALL") n += 1;
  if (f.projectIds.length > 0) n += 1;
  if (f.statuses.length > 0) n += 1;
  if (f.idleEnabled) n += 1;
  if (f.showOffline) n += 1;
  return n;
}

export function AgentsPanel() {
  const panel = useMonitoringPanel();
  const { data: agentsRaw } = useSWR<
    AgentActiveRow[] | Record<string, AgentActiveRow>
  >("/panel/agents/active", swrFetcher);
  const agentsActive: AgentActiveRow[] = useMemo(
    () =>
      Array.isArray(agentsRaw)
        ? agentsRaw
        : agentsRaw
          ? Object.values(agentsRaw)
          : [],
    [agentsRaw],
  );
  const { data: projects = [] } = useSWR<{ value: string; label: string }[]>(
    "/callcenter/projects/list",
    swrFetcher,
  );

  // `filters` (estado APLICADO) persiste por usuário via sistema de
  // preferências. `pending` é estado local do sheet — só vira `filters`
  // no Apply. Mantém pending em sync quando filters muda (login, etc.).
  const [filters, setFilters] = usePreference(
    "monitoring.agents.filters",
    DEFAULT_AGENT_FILTERS,
  );
  const [pending, setPending] = useState<AgentFilters>(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com preference externa `filters` (troca de usuário/login)
    setPending(filters);
  }, [filters]);
  const [kpiVisible, setKpiVisible] = usePreference(
    "monitoring.agents.kpiVisible",
    true,
  );
  const toggleKpi = useCallback(
    () => setKpiVisible(!kpiVisible),
    [kpiVisible, setKpiVisible],
  );
  const [selectedExt, setSelectedExt] = useState<string | null>(null);
  const [sort, setSort] = useState<{
    sortBy: string;
    sortOrder: "ASC" | "DESC";
  }>({
    sortBy: "status",
    sortOrder: "ASC",
  });

  // KPIs recalculam apenas quando uma das slices relevantes muda — evita
  // varredura full do panel a cada re-render quando só campos não-KPI mudaram.
  // "Ociosos" usa o mesmo critério da listagem (deriveAgentStatus), então
  // depende do switch + threshold e das slices que a cascata lê (DND/SIP).
  const kpis = useMemo(
    () => deriveAgentKpis(panel, filters.idleEnabled, filters.idleMinutes),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lista de slices específicos do panel; ignorar o objeto inteiro evita recálculo a cada re-render do WS
    [
      panel.loggedExtensions,
      panel.idlesAgents,
      panel.eventStatus,
      panel.extensionsCalls,
      panel.extensionsDnd,
      panel.extensionsStatus,
      filters.idleEnabled,
      filters.idleMinutes,
    ],
  );

  // Sets memoizados — evita Array.includes O(n) por linha em filter/sort/render.
  // Array.isArray defende contra null/undefined que o WS real pode entregar
  // antes do `initialize`.
  const loggedSet = useMemo(
    () =>
      new Set(
        Array.isArray(panel.loggedExtensions) ? panel.loggedExtensions : [],
      ),
    [panel.loggedExtensions],
  );
  const dndSet = useMemo(
    () =>
      new Set(Array.isArray(panel.extensionsDnd) ? panel.extensionsDnd : []),
    [panel.extensionsDnd],
  );
  // Map para lookup O(1) de active agent info por ramal — usado no filter de
  // projeto (evita find() O(n²)) e na construção do selectedAgent.
  const byExt = useMemo(() => {
    const m = new Map<string, (typeof agentsActive)[number]>();
    for (const a of agentsActive) m.set(a.extension, a);
    return m;
  }, [agentsActive]);

  const rows = useMemo<AgentRow[]>(() => {
    const list = agentsActive.map((a) => ({
      extension: a.extension,
      name: a.name,
      project_name: a.project_name ?? undefined,
      shift: a.shift ?? undefined,
    }));

    return list.filter((r) => {
      const isLogged = loggedSet.has(Number(r.extension));
      if (!filters.showOffline && !isLogged) return false;

      if (filters.search) {
        const q = filters.search.toLowerCase();
        if (!r.extension.includes(q) && !r.name.toLowerCase().includes(q))
          return false;
      }

      if (filters.shift !== "ALL" && r.shift !== filters.shift) return false;

      if (filters.projectIds.length > 0) {
        const pid = byExt.get(r.extension)?.project_id;
        if (!pid || !filters.projectIds.includes(String(pid))) return false;
      }

      if (filters.statuses.length > 0) {
        const derived = deriveAgentStatus({
          ext: r.extension,
          panel,
          idleEnabled: filters.idleEnabled,
          idleMinutes: filters.idleMinutes,
          loggedSet,
          dndSet,
        });
        if (!filters.statuses.includes(derived.status)) return false;
      }

      return true;
    });
  }, [agentsActive, panel, filters, loggedSet, dndSet, byExt]);

  // Order canonical para sort por status (espelha statusInfo.order do ez-call-front):
  // disponível primeiro, depois em ligação, recebendo, originando, pausa, ocioso,
  // bloqueado, indisponível, offline.
  const sortedRows = useMemo<AgentRow[]>(() => {
    const compareValue = (r: AgentRow, key: string): string | number => {
      switch (key) {
        case "name":
          return r.name?.toLowerCase() ?? "";
        case "project_name":
          return r.project_name?.toLowerCase() ?? "";
        case "shift":
          return r.shift?.toLowerCase() ?? "";
        case "extension":
          return Number(r.extension) || 0;
        case "dnd":
        case "logged": {
          const extNum = Number(r.extension);
          return (key === "dnd" ? dndSet : loggedSet).has(extNum) ? 0 : 1;
        }
        case "status": {
          const d = deriveAgentStatus({
            ext: r.extension,
            panel,
            idleEnabled: filters.idleEnabled,
            idleMinutes: filters.idleMinutes,
            loggedSet,
            dndSet,
          });
          return statusOrder(d.status);
        }
        default:
          return "";
      }
    };

    const out = [...rows].sort((a, b) => {
      const va = compareValue(a, sort.sortBy);
      const vb = compareValue(b, sort.sortBy);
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
    rows,
    sort,
    panel,
    filters.idleEnabled,
    filters.idleMinutes,
    loggedSet,
    dndSet,
  ]);

  // Build the full agent object for the profile sheet
  const selectedAgent = useMemo(() => {
    if (!selectedExt) return null;
    const activeRow = byExt.get(selectedExt);
    if (!activeRow) return null;
    const derived = deriveAgentStatus({
      ext: selectedExt,
      panel,
      idleEnabled: filters.idleEnabled,
      idleMinutes: filters.idleMinutes,
      loggedSet,
      dndSet,
    });
    const num = parseInt(selectedExt);
    // `agentId` (PK da tabela `agents`) é necessário para
    // unpause/logout/unlock. Prioriza `event.agentId` (vivo no WS quando em
    // pausa), com fallback para `activeRow.id` (HTTP `/panel/agents/active`).
    const agentId = derived.event?.agentId ?? activeRow.id;
    return {
      extension: selectedExt,
      agentId,
      name: activeRow.name,
      project_name: activeRow.project_name ?? undefined,
      shift: activeRow.shift ?? undefined,
      email: activeRow.email ?? undefined,
      status: derived.status,
      event: derived.event,
      logged: loggedSet.has(num),
      dnd: dndSet.has(num),
      dndReason: panel.extensionsDndTypes[num],
      idleSeconds: derived.idleSeconds,
      idleMinutes: filters.idleMinutes,
      call: derived.call,
      unlockRequest: panel.unlockedRequests.includes(num),
    };
  }, [
    selectedExt,
    byExt,
    panel,
    filters.idleEnabled,
    filters.idleMinutes,
    loggedSet,
    dndSet,
  ]);

  return (
    <LiveTickProvider>
      <div className="px-6 pb-10">
        <PanelHeader
          connectionStatus={panel.connectionStatus}
          lastUpdate={panel.lastUpdate}
          kpi={
            kpiVisible ? (
              <KpiStrip
                items={[
                  {
                    label: "Operadores",
                    value: kpis.operadores,
                    tone: "indigo",
                    icon: Users,
                  },
                  {
                    label: "Ociosos",
                    value: kpis.ociosos,
                    tone: "violet",
                    icon: Coffee,
                  },
                  {
                    label: "Em Pausa",
                    value: kpis.emPausa,
                    tone: "rose",
                    icon: Coffee,
                  },
                  {
                    label: "Discando",
                    value: kpis.discando,
                    tone: "amber",
                    icon: PhoneCall,
                  },
                  {
                    label: "Em Ligação",
                    value: kpis.emLigacao,
                    tone: "emerald",
                    icon: Activity,
                  },
                ]}
              />
            ) : undefined
          }
          trailing={
            <div className="flex items-center gap-2">
              <ActionBar>
                <KpiToggleButton visible={kpiVisible} onToggle={toggleKpi} />
                <FullscreenButton />
                <AgentOptionsSheet
                  filters={pending}
                  onChange={setPending}
                  onApply={() => setFilters(pending)}
                  onClear={() => {
                    setPending(DEFAULT_AGENT_FILTERS);
                    setFilters(DEFAULT_AGENT_FILTERS);
                  }}
                  projects={projects}
                  activeFiltersCount={countActiveFilters(filters)}
                />
              </ActionBar>
            </div>
          }
        />

        <div className="mt-6">
          <AgentTable
            rows={sortedRows}
            panel={panel}
            onSelectRow={setSelectedExt}
            currentSort={sort}
            onSort={(sortBy, sortOrder) => setSort({ sortBy, sortOrder })}
            idleEnabled={filters.idleEnabled}
            idleMinutes={filters.idleMinutes}
            loggedSet={loggedSet}
            dndSet={dndSet}
          />
        </div>

        <AgentProfileSheet
          open={!!selectedExt}
          onClose={() => setSelectedExt(null)}
          agent={selectedAgent}
          onActionApplied={panel.applyActionPatch}
        />
      </div>
    </LiveTickProvider>
  );
}
