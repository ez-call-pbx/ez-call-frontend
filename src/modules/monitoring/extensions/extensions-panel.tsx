/**
 * ExtensionsPanel
 *
 * Painel `/monitoring/extensions` — 4 KPIs + grid denso 5-col com agrupamento
 * opcional por Departamento ou Projeto.
 *
 * @module modules/monitoring/extensions/extensions-panel
 */

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { Activity, PhoneCall, PhoneIncoming, Smartphone } from "lucide-react";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/swr";
import { usePreference } from "@/lib/preferences";
import { PanelHeader } from "../_shared/panel-header";
import { KpiStrip } from "../_shared/kpi-strip";
import { LiveTickProvider } from "../_shared/live-timer-context";
import { KpiToggleButton } from "../_shared/kpi-toggle-button";
import { FullscreenButton } from "../_shared/fullscreen-button";
import { ExtensionCardCompact } from "./extension-card-compact";
import {
  ExtensionOptionsSheet,
  DEFAULT_EXTENSION_FILTERS,
  type ExtensionFilters,
} from "./extension-options-sheet";
import { deriveExtensionKpis } from "./extension-kpi-derive";
import { ActionBar } from "@/components";

interface CardLike {
  statusCode: string;
  calls?: unknown;
  event?: { status?: string } | undefined;
  logged: boolean;
  dnd: boolean;
  type: "agent" | "extension";
  /** Segundos de ociosidade (do `panel.idlesAgents[ext]`). */
  idle?: number;
}

/**
 * Ordem canônica do status — espelha `statusInfo[slug].order` do
 * ez-call-front legado (constants.js). Disponível primeiro, depois quem
 * está em ação, e ramais inertes ao final.
 *
 * Tabela:
 *   0 disponivel | 1 emligacao | 2 recebendo | 3 originando | 4 ocioso
 *   5 empausa   | 6 atraso    | 7 bloqueado | 8 indisponivel | 9 offline
 */
function statusOrder(
  c: CardLike,
  idleThresholdSeconds: number,
  idleEnabled: boolean,
): number {
  // 1) Chamadas ativas (callStatusInfo do legado).
  const calls = c.calls;
  if (calls && typeof calls === "object") {
    const first = Object.values(calls as Record<string, unknown>)[0] as
      | { status_id?: string }
      | undefined;
    const sid = first?.status_id;
    if (sid === "6") return 1; // em ligação
    if (sid === "5") return 2; // recebendo
    if (sid === "4") return 3; // originando
  }

  // 2) Eventos de agente (pauseStatusInfo do legado).
  if (c.type === "agent" && c.event?.status) {
    const s = c.event.status;
    if (s === "LOCKED") return 7; // bloqueado
    if (s === "LATE") return 6; // atraso
    if (s === "PAUSA" || s === "ABERTO") return 5; // em pausa
  }

  // 3) Ocioso (só agente logado, sem chamada/pausa, idle acima do threshold).
  if (
    idleEnabled &&
    c.type === "agent" &&
    c.logged &&
    c.statusCode !== "4" &&
    typeof c.idle === "number" &&
    c.idle >= idleThresholdSeconds
  ) {
    return 4;
  }

  // 4) DND tratado como indisponível (mesma cor cinza do legado).
  if (c.dnd) return 8;

  // 5) Estado do device SIP / login.
  if (c.statusCode === "4") return 9; // offline (UNAVAILABLE)
  if (c.type === "agent" && !c.logged) return 9; // agente deslogado

  return 0; // disponível
}

interface AgentActiveRow {
  extension: string;
  name?: string;
  project_id?: number | string | null;
  project_name?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
}

interface ExtensionActiveRow {
  extension: string;
  name?: string;
  project_id?: number | string | null;
  project_name?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
}

/**
 * Row combinada — universo do painel de Ramais. Espelha o `agentsAndExtensions`
 * do ez-call-front legado: união de `/panel/agents/active` (operadores em
 * callcenter, têm project_id) e `/panel/extensions/active` (ramais admin em
 * departamentos, têm department_id). Cada ramal cadastrado aparece UMA vez,
 * com `type` distinguindo. O painel não itera `panel.extensionsStatus` (que
 * só traz ramais que falaram no PABX recentemente — perde ramais cadastrados
 * mas offline/silenciosos).
 */
interface ExtensionRow {
  extension: string;
  name?: string;
  type: "agent" | "extension";
  project_id?: string;
  department_id?: string;
}

function countActive(f: ExtensionFilters): number {
  let n = 0;
  if (f.showOffline) n += 1;
  if (f.projectIds.length > 0) n += 1;
  if (f.departmentIds.length > 0) n += 1;
  if (f.groupByDepartment) n += 1;
  if (f.groupByProject) n += 1;
  if (f.idleEnabled) n += 1;
  if (f.sortBy !== "extension") n += 1;
  return n;
}

export function ExtensionsPanel() {
  const panel = useMonitoringPanel();
  const { data: agentsRaw } = useSWR<
    AgentActiveRow[] | Record<string, AgentActiveRow>
  >("/panel/agents/active", swrFetcher);
  const { data: extensionsRaw } = useSWR<
    ExtensionActiveRow[] | Record<string, ExtensionActiveRow>
  >("/panel/extensions/active", swrFetcher);
  const agentsActive: AgentActiveRow[] = useMemo(
    () =>
      Array.isArray(agentsRaw)
        ? agentsRaw
        : agentsRaw
          ? Object.values(agentsRaw)
          : [],
    [agentsRaw],
  );
  const extensionsActive: ExtensionActiveRow[] = useMemo(
    () =>
      Array.isArray(extensionsRaw)
        ? extensionsRaw
        : extensionsRaw
          ? Object.values(extensionsRaw)
          : [],
    [extensionsRaw],
  );

  // Universo do painel: agents/active ∪ extensions/active. Cada ramal
  // cadastrado aparece UMA vez. Não usar `panel.extensionsStatus` como
  // fonte (perde ramais offline/silenciosos que ainda não falaram no PABX).
  const allExtensions: ExtensionRow[] = useMemo(() => {
    const rows: ExtensionRow[] = [];
    for (const a of agentsActive) {
      rows.push({
        extension: String(a.extension),
        name: a.name,
        type: "agent",
        project_id: a.project_id != null ? String(a.project_id) : undefined,
        department_id:
          a.department_id != null ? String(a.department_id) : undefined,
      });
    }
    for (const e of extensionsActive) {
      rows.push({
        extension: String(e.extension),
        name: e.name,
        type: "extension",
        project_id: e.project_id != null ? String(e.project_id) : undefined,
        department_id:
          e.department_id != null ? String(e.department_id) : undefined,
      });
    }
    // Ordenação igual ao legado: agents primeiro, depois extensions, ambos
    // ordenados por número de ramal asc.
    rows.sort((a, b) => {
      if (a.type === b.type) {
        return Number(a.extension) - Number(b.extension);
      }
      return a.type === "agent" ? -1 : 1;
    });
    return rows;
  }, [agentsActive, extensionsActive]);
  // Backend devolve `value` como number em alguns endpoints — normaliza
  // para string para casar com `c.project_id`/`c.department_id` (já em
  // string via `allExtensions`) e com `filters.projectIds: string[]`.
  // Sem essa normalização, `includes` falha (1 !== "1") e filtros zeram
  // tudo.
  const { data: projectsRaw = [] } = useSWR<
    { value: string | number; label: string }[]
  >("/callcenter/projects/list", swrFetcher);
  const { data: departmentsRaw = [] } = useSWR<
    { value: string | number; label: string }[]
  >("/pbx/departments/list", swrFetcher);
  const projects = useMemo(
    () => projectsRaw.map((p) => ({ value: String(p.value), label: p.label })),
    [projectsRaw],
  );
  const departments = useMemo(
    () =>
      departmentsRaw.map((d) => ({ value: String(d.value), label: d.label })),
    [departmentsRaw],
  );

  // `filters` (estado APLICADO) persiste por usuário via sistema de
  // preferências. `pending` é estado local do sheet — só vira `filters`
  // no Apply. Mantém pending em sync quando filters muda (login, etc.).
  const [filters, setFilters] = usePreference(
    "monitoring.extensions.filters",
    DEFAULT_EXTENSION_FILTERS,
  );
  const [pending, setPending] = useState<ExtensionFilters>(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com preference externa `filters` (troca de usuário/login)
    setPending(filters);
  }, [filters]);
  const [kpiVisible, setKpiVisible] = usePreference(
    "monitoring.extensions.kpiVisible",
    true,
  );
  const toggleKpi = useCallback(
    () => setKpiVisible(!kpiVisible),
    [kpiVisible, setKpiVisible],
  );

  // Sets memoizados — evitam Array.includes O(n) ao iterar centenas de ramais.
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

  const cards = useMemo(() => {
    // Mapeia universo cadastrado (agents/active ∪ extensions/active) para
    // os dados ao vivo vindos do WS. Ramais sem entrada em
    // `extensionsStatus` são tratados como UNAVAILABLE ("4") — espelha o
    // legado, que renderiza o card mesmo sem WS ter falado do ramal.
    const list = allExtensions.map((row) => {
      const extNum = Number(row.extension);
      const statusCode = panel.extensionsStatus[row.extension] ?? "4";
      return {
        extension: row.extension,
        name: row.name,
        type: row.type,
        statusCode,
        calls: panel.extensionsCalls[row.extension],
        event: panel.eventStatus[extNum],
        idle: panel.idlesAgents[row.extension],
        logged: loggedSet.has(extNum),
        dnd: dndSet.has(extNum),
        dndReason: panel.extensionsDndTypes[extNum],
        project_id: row.project_id,
        department_id: row.department_id,
      };
    });

    const filtered = list.filter((c) => {
      // Filtro de projeto: mantém ramais SEM project_id (extensões puras
      // de departamento) — só remove ramais com project_id que NÃO está
      // na seleção. Espelha legado: `includes(project_id) || !project_id`.
      if (
        filters.projectIds.length > 0 &&
        c.project_id &&
        !filters.projectIds.includes(c.project_id)
      ) {
        return false;
      }
      // Filtro de departamento: mesma semântica.
      if (
        filters.departmentIds.length > 0 &&
        c.department_id &&
        !filters.departmentIds.includes(c.department_id)
      ) {
        return false;
      }
      // showOffline=false: esconde indisponíveis.
      // - Agente: indisponível se SIP UNAVAILABLE OU não está logado.
      // - Extensão: indisponível se SIP UNAVAILABLE.
      if (!filters.showOffline) {
        const sipUnavailable = c.statusCode === "4";
        if (c.type === "agent") {
          const isAvailable = !sipUnavailable && c.logged;
          if (!isAvailable) return false;
        } else {
          if (sipUnavailable) return false;
        }
      }
      return true;
    });

    // Ordenação. Tie-breaker sempre por número de ramal asc — mantém
    // estabilidade visual entre re-renders quando dois cards empatam.
    const byExtension = (
      a: (typeof filtered)[number],
      b: (typeof filtered)[number],
    ) => Number(a.extension) - Number(b.extension);
    if (filters.sortBy === "name") {
      filtered.sort((a, b) => {
        const cmp = (a.name ?? "").localeCompare(b.name ?? "", "pt-BR", {
          sensitivity: "base",
        });
        return cmp !== 0 ? cmp : byExtension(a, b);
      });
    } else if (filters.sortBy === "status") {
      const idleSec = filters.idleMinutes * 60;
      filtered.sort((a, b) => {
        const cmp =
          statusOrder(a, idleSec, filters.idleEnabled) -
          statusOrder(b, idleSec, filters.idleEnabled);
        return cmp !== 0 ? cmp : byExtension(a, b);
      });
    } else {
      // "extension" — default; preserva ordem do allExtensions (agentes
      // primeiro, depois extensões, ambos por número).
      filtered.sort(byExtension);
    }
    return filtered;
  }, [allExtensions, panel, filters, loggedSet, dndSet]);

  // KPIs do header refletem o universo filtrado — coerente com o que o
  // usuário vê na grade. Sem isso, "Ramais" diria 7 enquanto a tela mostra
  // só 4 (depois de filtrar lixo PABX como 1000/1001/9999).
  const visibleExtensionsSet = useMemo(
    () => new Set(cards.map((c) => c.extension)),
    [cards],
  );
  const kpis = useMemo(
    () => deriveExtensionKpis(panel, visibleExtensionsSet),
    [panel, visibleExtensionsSet],
  );

  const groups = useMemo(() => {
    if (!filters.groupByDepartment && !filters.groupByProject) {
      return [{ key: "all", label: null as string | null, cards }];
    }
    const keyFn = filters.groupByDepartment
      ? (c: (typeof cards)[number]) => c.department_id ?? "—"
      : (c: (typeof cards)[number]) => c.project_id ?? "—";
    const labelMap = new Map<string, string>(
      (filters.groupByDepartment ? departments : projects).map((o) => [
        o.value,
        o.label,
      ]),
    );
    const acc = new Map<string, typeof cards>();
    for (const c of cards) {
      const k = keyFn(c);
      if (!acc.has(k)) acc.set(k, []);
      acc.get(k)!.push(c);
    }
    return Array.from(acc.entries()).map(([k, list]) => ({
      key: k,
      label: (labelMap.get(k) ?? "Sem grupo") as string | null,
      cards: list,
    }));
  }, [
    cards,
    filters.groupByDepartment,
    filters.groupByProject,
    departments,
    projects,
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
                    label: "Ramais",
                    value: kpis.total,
                    tone: "indigo",
                    icon: Smartphone,
                  },
                  {
                    label: "Originando",
                    value: kpis.originando,
                    tone: "amber",
                    icon: PhoneCall,
                  },
                  {
                    label: "Recebendo",
                    value: kpis.recebendo,
                    tone: "sky",
                    icon: PhoneIncoming,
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
                <ExtensionOptionsSheet
                  filters={pending}
                  onChange={setPending}
                  onApply={() => setFilters(pending)}
                  onClear={() => {
                    setPending(DEFAULT_EXTENSION_FILTERS);
                    setFilters(DEFAULT_EXTENSION_FILTERS);
                  }}
                  activeFiltersCount={countActive(filters)}
                  projects={projects}
                  departments={departments}
                />
              </ActionBar>
            </div>
          }
        />

        <div className="mt-6 space-y-8">
          {groups.map((g) => (
            <section key={g.key}>
              {g.label && (
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                  {g.label}
                </h3>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 2xl:grid-cols-10 gap-2">
                {g.cards.map((c) => (
                  <ExtensionCardCompact
                    key={c.extension}
                    extension={c.extension}
                    name={c.name}
                    statusCode={c.statusCode}
                    calls={c.calls}
                    event={c.event}
                    idle={c.idle}
                    idleEnabled={filters.idleEnabled}
                    idleMinutes={filters.idleMinutes}
                    logged={c.logged}
                    dnd={c.dnd}
                    dndReason={c.dndReason}
                    type={c.type}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </LiveTickProvider>
  );
}
