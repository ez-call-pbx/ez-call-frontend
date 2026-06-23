/**
 * DashboardPanel
 *
 * Página raiz `/monitoring`. Dashboard com 2 sections (Projetos / Departamentos),
 * cada uma com 4 KPIs + MultiSelect + Recharts line chart acumulando 10 amostras
 * a 1s. Toggles para esconder qualquer das sections.
 *
 * @module modules/monitoring/dashboard/dashboard-panel
 */

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { PhoneCall, Activity, PhoneIncoming, PhoneOff } from "lucide-react";
import { useMonitoringPanel } from "@/hooks/use-monitoring";
import { useEnabledModules } from "@/hooks/use-modules";
import { useAdminAuth } from "@/contexts/admin-auth-context";
import { swrFetcher } from "@/lib/swr";
import { usePreference } from "@/lib/preferences";
import { PanelHeader } from "../_shared/panel-header";
import { KpiToggleButton } from "../_shared/kpi-toggle-button";
import { FullscreenButton } from "../_shared/fullscreen-button";
import { KpiStrip } from "../_shared/kpi-strip";
import { useRealtimeBuffer } from "../_shared/realtime-buffer";
import { DashboardSection } from "./section";
import {
  DashboardOptionsSheet,
  DEFAULT_DASHBOARD_FILTERS,
  type DashboardFilters,
} from "./dashboard-options-sheet";
import { countByStatus } from "./derive-counts";
import { ActionBar } from "@/components";

/**
 * Conta filtros "ativos" relativo ao default (tudo visível, seleção
 * cobrindo todos os universos). Cada section conta no máximo 1:
 *  - 1 se a section está oculta (showX=false), OU
 *  - 1 se a seleção é parcial (subset estrito do universo de opções).
 * Ambos os critérios são exclusivos (oculta = não conta seleção).
 *
 * Uma section cujo módulo está desligado (`callcenter`/`pbx`) não conta —
 * seus controles nem aparecem no sheet, então não são "filtro do usuário".
 */
function countActiveFilters(
  f: DashboardFilters,
  projectsTotal: number,
  departmentsTotal: number,
  callcenterEnabled: boolean,
  pbxEnabled: boolean,
): number {
  let n = 0;
  if (callcenterEnabled) {
    if (!f.showProjects) {
      n += 1;
    } else if (projectsTotal > 0 && f.selectedProjects.length < projectsTotal) {
      n += 1;
    }
  }
  if (pbxEnabled) {
    if (!f.showDepartments) {
      n += 1;
    } else if (
      departmentsTotal > 0 &&
      f.selectedDepartments.length < departmentsTotal
    ) {
      n += 1;
    }
  }
  return n;
}

interface FlatOption {
  value: string;
  label: string;
}
interface AgentActiveRow {
  extension: string;
  project_id?: number | string | null;
  project_name?: string | null;
  department_id?: number | string | null;
  department_name?: string | null;
}
interface ExtensionActiveRow {
  extension: string;
  name?: string;
  project_id?: number | string | null;
  department_id?: number | string | null;
}

export function DashboardPanel() {
  // Espelha a convenção do v1 (ez-call-front): este painel apontava para
  // /monitoring-dashboard, um endpoint dedicado com payload reduzido (só
  // subjects relevantes para KPIs agregados). O servidor v2 atual aceita
  // qualquer path mas ainda não filtra — quando filtrar, o Dashboard
  // recebe automaticamente o tráfego enxuto sem mudar aqui.
  const panel = useMonitoringPanel("/monitoring-dashboard");

  // Módulos globais (feature flags) gateiam as sections: Projetos⇔callcenter,
  // Departamentos⇔pbx. Fonte VIVA (poll + on-focus) com fallback ao snapshot do
  // login enquanto não resolve — mesmo padrão do Sidebar (sem piscar no mount).
  // Um toggle de módulo em Configurações some/aparece a section sem relogar.
  const { modules: liveModules } = useEnabledModules();
  const { hasModule: hasSnapshotModule } = useAdminAuth();
  const isModuleEnabled = useCallback(
    (m: string) =>
      liveModules ? liveModules.includes(m) : hasSnapshotModule(m),
    [liveModules, hasSnapshotModule],
  );
  const callcenterEnabled = isModuleEnabled("callcenter");
  const pbxEnabled = isModuleEnabled("pbx");

  const { data: projects = [] } = useSWR<FlatOption[]>(
    "/callcenter/projects/list",
    swrFetcher,
  );
  const { data: departments = [] } = useSWR<FlatOption[]>(
    "/pbx/departments/list",
    swrFetcher,
  );
  // /panel/agents/active devolve agentes com `project_id`. /panel/extensions/active
  // devolve ramais com `department_id`. O dashboard agrega ambos para mapear
  // `extension → project/department` (mesmo pattern do ez-call-front legado).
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

  // `filters` (estado APLICADO) persiste por usuário via sistema de
  // preferências. `pending` é estado local do sheet — só vira `filters`
  // no Apply. Mantém pending em sync quando filters muda (login, etc.).
  const [filters, setFilters] = usePreference(
    "monitoring.dashboard.filters",
    DEFAULT_DASHBOARD_FILTERS,
  );
  const [pending, setPending] = useState<DashboardFilters>(filters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com preference externa `filters` (troca de usuário/login)
    setPending(filters);
  }, [filters]);

  const [kpiVisible, setKpiVisible] = usePreference(
    "monitoring.dashboard.kpiVisible",
    true,
  );
  const toggleKpi = useCallback(
    () => setKpiVisible(!kpiVisible),
    [kpiVisible, setKpiVisible],
  );

  // Default: ao receber as listas, seleciona todos os itens uma vez —
  // só quando o usuário ainda não tem preferência salva (selectedX vazio
  // ao mesmo tempo que a lista carregou). Não sobrescreve seleção manual.
  const seededRef = useRef({ projects: false, departments: false });
  useEffect(() => {
    if (seededRef.current.projects) return;
    if (projects.length === 0) return;
    if (filters.selectedProjects.length > 0) {
      seededRef.current.projects = true;
      return; // user já tem preferência salva
    }
    const all = projects.map((p) => String(p.value));
    setFilters({ ...filters, selectedProjects: all });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seed inicial de seleção quando a lista chega via API (one-shot via ref)
    setPending((p) => ({ ...p, selectedProjects: all }));
    seededRef.current.projects = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects]);
  useEffect(() => {
    if (seededRef.current.departments) return;
    if (departments.length === 0) return;
    if (filters.selectedDepartments.length > 0) {
      seededRef.current.departments = true;
      return;
    }
    const all = departments.map((d) => String(d.value));
    setFilters({ ...filters, selectedDepartments: all });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- seed inicial de seleção quando a lista chega via API (one-shot via ref)
    setPending((p) => ({ ...p, selectedDepartments: all }));
    seededRef.current.departments = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [departments]);

  // Agrega agentes + ramais — agentes trazem `project_id` (operadores em projeto
  // de callcenter), ramais trazem `department_id` (ramais administrativos de
  // departamento). Mesma fonte combinada do ez-call-front legado.
  const extByProject = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of agentsActive) {
      if (!a.project_id) continue;
      const key = String(a.project_id);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(a.extension);
    }
    for (const e of extensionsActive) {
      if (!e.project_id) continue;
      const key = String(e.project_id);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(e.extension);
    }
    return map;
  }, [agentsActive, extensionsActive]);

  const extByDepartment = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const a of agentsActive) {
      if (!a.department_id) continue;
      const key = String(a.department_id);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(a.extension);
    }
    for (const e of extensionsActive) {
      if (!e.department_id) continue;
      const key = String(e.department_id);
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(e.extension);
    }
    return map;
  }, [agentsActive, extensionsActive]);

  // Filter sets sempre Set<string> (nunca undefined) — universo vazio
  // significa "nada para contar", semântica consistente com seleção zerada.
  // Lê de `filters` (estado aplicado), não de `pending`.
  const projectsFilterSet = useMemo(() => {
    const s = new Set<string>();
    for (const k of filters.selectedProjects)
      extByProject.get(k)?.forEach((e) => s.add(e));
    return s;
  }, [filters.selectedProjects, extByProject]);

  const departmentsFilterSet = useMemo(() => {
    const s = new Set<string>();
    for (const k of filters.selectedDepartments)
      extByDepartment.get(k)?.forEach((e) => s.add(e));
    return s;
  }, [filters.selectedDepartments, extByDepartment]);

  const currentProjects = countByStatus(panel, projectsFilterSet);
  const currentDepartments = countByStatus(panel, departmentsFilterSet);

  const bufferProjects = useRealtimeBuffer(
    () => countByStatus(panel, projectsFilterSet),
    10,
    1000,
  );
  const bufferDepartments = useRealtimeBuffer(
    () => countByStatus(panel, departmentsFilterSet),
    10,
    1000,
  );

  // KPIs agregados para o header — união dos universos visíveis (sections
  // ligadas). Union (não soma) evita double-count quando um mesmo ramal
  // está em projeto E departamento.
  const aggregateFilterSet = useMemo(() => {
    const s = new Set<string>();
    if (callcenterEnabled && filters.showProjects)
      projectsFilterSet.forEach((e) => s.add(e));
    if (pbxEnabled && filters.showDepartments)
      departmentsFilterSet.forEach((e) => s.add(e));
    return s;
  }, [
    callcenterEnabled,
    pbxEnabled,
    filters.showProjects,
    filters.showDepartments,
    projectsFilterSet,
    departmentsFilterSet,
  ]);
  const aggregate = countByStatus(panel, aggregateFilterSet);

  // Backend devolve `value` como number em alguns endpoints — normaliza para
  // string para casar com o `selectedX: string[]` do MultiSelect.
  const projectsStr = useMemo(
    () => projects.map((p) => ({ value: String(p.value), label: p.label })),
    [projects],
  );
  const departmentsStr = useMemo(
    () => departments.map((d) => ({ value: String(d.value), label: d.label })),
    [departments],
  );

  return (
    <div className="px-6 pb-10">
      <PanelHeader
        connectionStatus={panel.connectionStatus}
        lastUpdate={panel.lastUpdate}
        kpi={
          kpiVisible ? (
            <KpiStrip
              items={[
                {
                  label: "Originando",
                  value: aggregate.originando,
                  tone: "amber",
                  icon: PhoneCall,
                },
                {
                  label: "Em Ligação",
                  value: aggregate.emLigacao,
                  tone: "emerald",
                  icon: Activity,
                },
                {
                  label: "Recebendo",
                  value: aggregate.recebendo,
                  tone: "sky",
                  icon: PhoneIncoming,
                },
                {
                  label: "Indisponível",
                  value: aggregate.indisponivel,
                  tone: "rose",
                  icon: PhoneOff,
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
              <DashboardOptionsSheet
                filters={pending}
                onChange={setPending}
                onApply={() => setFilters(pending)}
                onClear={() => {
                  // Reseta para "tudo selecionado + ambos visíveis", igual
                  // ao seed inicial — não usa DEFAULT_DASHBOARD_FILTERS (que
                  // tem arrays vazios e zeraria a seleção).
                  const allProjects = projectsStr.map((p) => p.value);
                  const allDepartments = departmentsStr.map((d) => d.value);
                  const reset: DashboardFilters = {
                    showProjects: true,
                    showDepartments: true,
                    selectedProjects: allProjects,
                    selectedDepartments: allDepartments,
                  };
                  setPending(reset);
                  setFilters(reset);
                }}
                projectOptions={projectsStr}
                departmentOptions={departmentsStr}
                callcenterEnabled={callcenterEnabled}
                pbxEnabled={pbxEnabled}
                activeFiltersCount={countActiveFilters(
                  filters,
                  projectsStr.length,
                  departmentsStr.length,
                  callcenterEnabled,
                  pbxEnabled,
                )}
              />
            </ActionBar>
          </div>
        }
      />

      <div className="mt-6 space-y-10">
        {/* Section gateada por módulo: Projetos⇔callcenter, Departamentos⇔pbx.
            Módulo desligado esconde a section (e seus controles no sheet)
            independentemente do toggle do usuário. */}
        {callcenterEnabled && filters.showProjects && (
          <DashboardSection
            title="Projetos"
            current={currentProjects}
            buffer={bufferProjects}
          />
        )}
        {pbxEnabled && filters.showDepartments && (
          <DashboardSection
            title="Departamentos"
            current={currentDepartments}
            buffer={bufferDepartments}
          />
        )}
        {!callcenterEnabled && !pbxEnabled && (
          <div className="rounded-md border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            Nenhum módulo de monitoramento (PABX/Call Center) está ativo.
          </div>
        )}
        {(callcenterEnabled || pbxEnabled) &&
          !(callcenterEnabled && filters.showProjects) &&
          !(pbxEnabled && filters.showDepartments) && (
            <div className="rounded-md border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
              Habilite ao menos uma section nas opções (botão à direita).
            </div>
          )}
      </div>
    </div>
  );
}
