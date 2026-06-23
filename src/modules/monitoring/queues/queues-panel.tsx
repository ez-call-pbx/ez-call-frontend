/**
 * QueuesPanel
 *
 * Painel `/monitoring/queues`.
 *
 * - Empty state quando vazio (nenhuma fila selecionada)
 * - 3 KPIs no header: Filas Selecionadas · Em Ligação · Em Espera
 * - Stack vertical de QueueCard (1 fila por linha, largura total)
 * - Click em membro abre AgentProfileSheet (reuso direto do painel de Agentes)
 * - Hidrata `idleEnabled`/`idleMinutes` do localStorage (mesmas keys do
 *   ez-call-front: `showIdle` e `idleTimeFilter`)
 *
 * @module modules/monitoring/queues/queues-panel
 */

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { Activity, Clock, List } from "lucide-react";
import { useQueuesMonitoring } from "@/hooks/use-monitoring";
import type { MonitoringPanelState } from "@/hooks/use-monitoring";
import { swrFetcher } from "@/lib/swr";
import { usePreference } from "@/lib/preferences";
import { PanelHeader } from "../_shared/panel-header";
import { KpiStrip } from "../_shared/kpi-strip";
import { LiveTickProvider } from "../_shared/live-timer-context";
import { KpiToggleButton } from "../_shared/kpi-toggle-button";
import { FullscreenButton } from "../_shared/fullscreen-button";
import { AgentProfileSheet } from "../agents/agent-profile-sheet";
import type { AgentProfileData } from "../agents/agent-profile-sheet";
import { deriveAgentStatus } from "../agents/agent-utils";
import { QueuesEmptyState } from "./queues-empty-state";
import { QueueCard } from "./queue-card";
import {
  QueueOptionsSheet,
  DEFAULT_QUEUE_FILTERS,
  type QueueFilters,
} from "./queue-options-sheet";
import { ActionBar } from "@/components";

interface AgentActiveRow {
  /** PK da tabela `agents` — necessário para endpoints `/callcenter/events/*`. */
  id: number;
  extension: string;
  name: string;
  project_name?: string | null;
  shift?: string | null;
  email?: string | null;
}

function countActive(f: QueueFilters): number {
  let n = 0;
  if (f.queueIds.length > 0) n += 1;
  if (f.statuses.length > 0) n += 1;
  if (f.showOfflineMembers) n += 1;
  if (f.idleEnabled) n += 1;
  if (!f.showAgents) n += 1;
  if (!f.showExtensions) n += 1;
  return n;
}

export function QueuesPanel() {
  // Painel de Filas usa APENAS o WS /queues (igual ao ez-call-front legado).
  // Nada de useMonitoringPanel aqui — esse hook é do painel de Ramais e
  // traz dados de outro contexto (todo o PABX). Misturar gera inconsistência.
  const queuesState = useQueuesMonitoring();
  // Slim do ez-call-api registra essa rota como `/queues/list/` (com barra
  // final) — sem a barra retorna 404. Ver docs/MONITORING_RULES.md e memo
  // [[feedback-trailing-slash-routes]].
  const { data: queueOptionsRaw = [] } = useSWR<
    {
      value: number | string;
      label: string;
      is_dialer?: boolean;
      campaign_name?: string | null;
    }[]
  >("/queues/list/?surface=monitor", swrFetcher);
  // No MultiSelect exibimos `{nome} ({numero})` (número apagado) para o
  // supervisor identificar a fila rapidamente — daí os campos `name`/`number`
  // separados. `label` (`{numero} - {nome}`) é mantido para o título do
  // QueueCard (via `selectedQueues`/`byId`). `value` é coerced para string
  // (Maps/Sets do painel assumem keys string — ver MONITORING_RULES seção 3).
  const queueOptions = useMemo(
    () =>
      queueOptionsRaw.map((q) => ({
        value: String(q.value),
        name: q.label,
        number: String(q.value),
        label: `${q.value} - ${q.label}`,
        isDialer: q.is_dialer ?? false,
        campaignName: q.campaign_name ?? null,
      })),
    [queueOptionsRaw],
  );
  // `filters` (estado APLICADO) persiste por usuário via sistema de
  // preferências. Múltiplos consumers da mesma chave ficam em sync via
  // EventTarget — resolve o bug de "filas vazias após navegar entre
  // painéis" (o useMemo([]) anterior capturava localStorage só no mount).
  const [filters, setFilters] = usePreference(
    "monitoring.queues.filters",
    DEFAULT_QUEUE_FILTERS,
  );
  // `pending` (editado no Sheet) NÃO persiste — só vira `filters` no
  // Apply. Estado local de UI.
  const [pending, setPending] = useState<QueueFilters>(filters);
  // Mantém `pending` sincronizado quando o user troca de aba/login e
  // `filters` é re-hidratado de outro userId. Sem isso, o sheet abriria
  // com o estado pendente antigo.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync com preference externa `filters` (troca de usuário/login)
    setPending(filters);
  }, [filters]);
  const [selectedExt, setSelectedExt] = useState<string | null>(null);
  const [kpiVisible, setKpiVisible] = usePreference(
    "monitoring.queues.kpiVisible",
    true,
  );
  const toggleKpi = useCallback(
    () => setKpiVisible(!kpiVisible),
    [kpiVisible, setKpiVisible],
  );

  // Fetch lazy: só busca a lista de agentes ativos quando o user abre o
  // perfil de algum membro (selectedExt setado). Sem ninguém selecionado,
  // o painel de filas não precisa desses dados — economiza request a cada
  // mount em /monitoring/queues. Quando o sheet abre, há um pequeno delay
  // até o nome/projeto aparecerem (fallback "Ramal {ext}" enquanto carrega),
  // aceitável dado o ganho de não fetchar à toa.
  const { data: agentsRaw } = useSWR<
    AgentActiveRow[] | Record<string, AgentActiveRow>
  >(selectedExt ? "/panel/agents/active" : null, swrFetcher);
  const agentsActive: AgentActiveRow[] = useMemo(
    () =>
      Array.isArray(agentsRaw)
        ? agentsRaw
        : agentsRaw
          ? Object.values(agentsRaw)
          : [],
    [agentsRaw],
  );

  // (Efeitos antigos de localStorage.setItem removidos — `usePreference`
  // já grava automaticamente no storage com prefixo por usuário.)

  // Reconciliação one-shot: assim que /queues/list/ retorna, descarta IDs
  // do localStorage que não existem mais no backend (filas deletadas).
  // Sem isso, o usuário poderia ficar com 5 IDs órfãos no estado, bloqueando
  // o limite do MultiSelect e não conseguir selecionar nada novo.
  const reconciledRef = useRef(false);
  useEffect(() => {
    if (reconciledRef.current) return;
    if (queueOptions.length === 0) return; // ainda carregando
    reconciledRef.current = true;
    const validIds = new Set(queueOptions.map((o) => o.value));
    const filtered = filters.queueIds.filter((id) => validIds.has(id));
    if (filtered.length !== filters.queueIds.length) {
      setFilters({ ...filters, queueIds: filtered });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reconciliação one-shot ao receber options da API
      setPending((p) => ({ ...p, queueIds: filtered }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot guardado por reconciledRef; setFilters/filters lidos como snapshot
  }, [queueOptions, filters.queueIds]);

  // Filas selecionadas com label resolvido (a partir do queueOptions HTTP).
  // O array de filas em si NÃO vem do WS — o hook só entrega peças soltas
  // (extension_status, calls, waiting entries). Cada QueueCard fetcha seus
  // próprios members via `/queues/{id}/members/list/`.
  const selectedQueues = useMemo(() => {
    const byId = new Map(queueOptions.map((o) => [o.value, o]));
    return filters.queueIds.map((id) => {
      const opt = byId.get(id);
      return {
        id,
        // Nome puro da fila (o id vai separado, exibido como muted no card).
        label: opt?.name ?? id,
        isDialer: opt?.isDialer ?? false,
        campaignName: opt?.campaignName ?? null,
      };
    });
  }, [filters.queueIds, queueOptions]);

  // Achatamento de queueExtensionStatus (mapa fila→ramal→sipCode) para um
  // dict `extensionsStatus` por ramal (último valor ganha em caso de
  // colisão entre filas — na prática status SIP é do device, não da fila).
  // Defesa: alguns entries vêm como array (ex: `9000901: [1]`) — ignora.
  const flatExtensionsStatus = useMemo(() => {
    const out: Record<string, string> = {};
    for (const queueId of Object.keys(queuesState.queueExtensionStatus)) {
      const queueMap = queuesState.queueExtensionStatus[queueId];
      if (!queueMap || typeof queueMap !== "object" || Array.isArray(queueMap))
        continue;
      for (const [ext, code] of Object.entries(queueMap)) {
        out[ext] = String(code);
      }
    }
    return out;
  }, [queuesState.queueExtensionStatus]);

  // panel-like construído a partir do WS /queues — passa para
  // `deriveAgentStatus` que originalmente foi escrito para o shape do
  // /monitoring-panel. Mantém a função reutilizável sem refactor pesado.
  const panel: MonitoringPanelState = useMemo(
    () => ({
      agents: {},
      loggedExtensions: queuesState.loggedExtensions,
      eventStatus: queuesState.eventStatus,
      idlesAgents: queuesState.idlesAgents,
      extensionsDnd: queuesState.extensionDnd,
      extensionsDndTypes: queuesState.extensionDndTypes,
      extensionsStatus: flatExtensionsStatus,
      extensionsCalls: queuesState.queueExtensionsCalls,
      unlockedRequests: queuesState.unlockedRequests,
      connectionStatus: queuesState.connectionStatus,
      lastUpdate: new Date(),
    }),
    [
      queuesState.loggedExtensions,
      queuesState.eventStatus,
      queuesState.idlesAgents,
      queuesState.extensionDnd,
      queuesState.extensionDndTypes,
      flatExtensionsStatus,
      queuesState.queueExtensionsCalls,
      queuesState.unlockedRequests,
      queuesState.connectionStatus,
    ],
  );

  // Sets memoizados — evitam Array.includes O(n) por membro em N filas.
  const loggedSet = useMemo(
    () => new Set<number>(panel.loggedExtensions),
    [panel.loggedExtensions],
  );
  const dndSet = useMemo(
    () => new Set<number>(panel.extensionsDnd),
    [panel.extensionsDnd],
  );
  // Map para lookup O(1) de active agent info — usado no selectedAgent.
  const agentsByExt = useMemo(() => {
    const m = new Map<string, (typeof agentsActive)[number]>();
    for (const a of agentsActive) m.set(a.extension, a);
    return m;
  }, [agentsActive]);

  // KPIs globais: filas selecionadas, em ligação, em espera.
  // "Em ligação" = ramais de membros das filas selecionadas com call ativa.
  // Membros vêm do queueExtensionStatus (mapa fila→ramal→estado).
  const totalQueuesSelected = selectedQueues.length;
  const totalTalking = useMemo(() => {
    const exts = new Set<string>();
    for (const { id } of selectedQueues) {
      const queueMembers = queuesState.queueExtensionStatus[id] ?? {};
      for (const ext of Object.keys(queueMembers)) {
        const calls = queuesState.queueExtensionsCalls[ext];
        if (
          calls &&
          typeof calls === "object" &&
          Object.keys(calls).length > 0
        ) {
          exts.add(ext);
        }
      }
    }
    return exts.size;
  }, [
    selectedQueues,
    queuesState.queueExtensionStatus,
    queuesState.queueExtensionsCalls,
  ]);
  const totalWaiting = useMemo(() => {
    // Soma o tamanho de cada lista de chamadas das filas selecionadas.
    // Server entrega `waitingByQueue: { queueId: [calls...] }`.
    return filters.queueIds.reduce(
      (sum, id) => sum + (queuesState.waitingByQueue[id]?.length ?? 0),
      0,
    );
  }, [queuesState.waitingByQueue, filters.queueIds]);

  // Profile do agente selecionado (para o AgentProfileSheet).
  // Como os members agora são carregados dentro de cada QueueCard (via
  // HTTP), o fallback de nome quando o ramal não tem agente cadastrado
  // ficou impreciso — usa `Ramal {ext}` direto. Aceitável: a maioria dos
  // clicks vem de members com agent vinculado.
  const selectedAgent: AgentProfileData | null = useMemo(() => {
    if (!selectedExt) return null;
    const activeRow = agentsByExt.get(selectedExt);
    const name = activeRow?.name ?? `Ramal ${selectedExt}`;
    const derived = deriveAgentStatus({
      ext: selectedExt,
      panel,
      idleEnabled: filters.idleEnabled,
      idleMinutes: filters.idleMinutes,
      loggedSet,
      dndSet,
    });
    const num = parseInt(selectedExt);
    // PK do agente — prioriza `event.agentId` (WS, vivo durante pausa) e
    // cai para `activeRow.id` (HTTP `/panel/agents/active`). Sem isso,
    // unpause/logout/unlock retornam erro silencioso no backend.
    const agentId = derived.event?.agentId ?? activeRow?.id;
    return {
      extension: selectedExt,
      agentId,
      name,
      project_name: activeRow?.project_name ?? undefined,
      shift: activeRow?.shift ?? undefined,
      email: activeRow?.email ?? undefined,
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
    agentsByExt,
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
          connectionStatus={queuesState.connectionStatus}
          kpi={
            kpiVisible && filters.queueIds.length > 0 ? (
              <KpiStrip
                items={[
                  {
                    label: "Filas selecionadas",
                    value: totalQueuesSelected,
                    tone: "indigo",
                    icon: List,
                  },
                  {
                    label: "Em ligação",
                    value: totalTalking,
                    tone: "emerald",
                    icon: Activity,
                  },
                  {
                    label: "Em espera",
                    value: totalWaiting,
                    tone: "amber",
                    icon: Clock,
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
                <QueueOptionsSheet
                  filters={pending}
                  onChange={setPending}
                  onApply={() => setFilters(pending)}
                  onClear={() => {
                    setPending(DEFAULT_QUEUE_FILTERS);
                    setFilters(DEFAULT_QUEUE_FILTERS);
                  }}
                  activeFiltersCount={countActive(filters)}
                  queues={queueOptions}
                />
              </ActionBar>
            </div>
          }
        />

        <div className="mt-6">
          {filters.queueIds.length === 0 ? (
            <QueuesEmptyState />
          ) : (
            <div className="space-y-4">
              {selectedQueues.map((q) => (
                <QueueCard
                  key={q.id}
                  queueId={q.id}
                  queueLabel={q.label}
                  isDialer={q.isDialer}
                  campaignName={q.campaignName}
                  queuesState={queuesState}
                  idleEnabled={filters.idleEnabled}
                  idleMinutes={filters.idleMinutes}
                  showOfflineMembers={filters.showOfflineMembers}
                  showAgents={filters.showAgents}
                  showExtensions={filters.showExtensions}
                  onMemberClick={setSelectedExt}
                  loggedSet={loggedSet}
                  dndSet={dndSet}
                />
              ))}
            </div>
          )}
        </div>

        <AgentProfileSheet
          open={!!selectedExt}
          onClose={() => setSelectedExt(null)}
          agent={selectedAgent}
          onActionApplied={queuesState.applyActionPatch}
        />
      </div>
    </LiveTickProvider>
  );
}
