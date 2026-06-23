/**
 * Presentation Mode — Factories registry
 *
 * Cada factory produz o estado inicial (seed) de um dataset.
 * Roda no servidor Next, não vai para o bundle do cliente.
 *
 * @module lib/presentation/factories
 */

import {
  mockHomeDepartmentsRaw,
  mockHomeProjectsRaw,
  mockPbxDashboardRaw,
  mockCallCenterDashboardRaw,
  mockQueuesRaw,
  mockCallRecordsRaw,
} from "./dashboards-raw";
import { phoneListFactory } from "./phone-list";
import { systemUsersFactory } from "./system-users";
import { pbxDepartmentsFactory } from "./pbx-departments";
import { pbxExtensionsFactory } from "./pbx-extensions";
import { callCenterProjectsFactory } from "./call-center-projects";
import { callCenterPausesFactory } from "./call-center-pauses";
import { callCenterAgentsFactory } from "./call-center-agents";
import { queuesFactory } from "./queues";
import { queueMembersFactory } from "./queue-members";
import { queueSlaFactory } from "./queue-sla";
import { monitoringActiveAgentsFactory } from "./monitoring-active-agents";
import {
  callRecordsIncomingFactory,
  callRecordsOutgoingFactory,
  callRecordsInternalFactory,
} from "./call-records-list";
import {
  pbxAnalyticReportFactory,
  pbxSyntheticReportFactory,
  ccAnalyticReportFactory,
  ccSyntheticReportFactory,
  ccOperationalReportFactory,
  ccPausesReportFactory,
  ccUnlocksReportFactory,
} from "./reports";

 
export type FactoryFn<T = any> = (opts?: { seed?: number }) => T;

/**
 * Versão por dataset. Incrementar quando o shape mudar — força reseed
 * silencioso no próximo load (mismatch é detectado em client.ts).
 */
export const FACTORY_VERSIONS: Record<string, number> = {
  // v2 (todos): introduzido _canonical.ts unificando nomes/people. Bump
  // força reseed automático no próximo load — admins com IndexedDB v1
  // recebem datasets atualizados sem precisar clicar "Resetar" no banner.
  "home-departments": 2,
  "home-projects": 2,
  "pbx-dashboard": 2,
  "call-center-dashboard": 2,
  "queues-overview": 2,
  "call-records-overview": 2,
  "phone-list": 2,
  "system-users": 2,
  "pbx-departments": 2,
  "pbx-extensions": 2,
  "call-center-projects": 2,
  "call-center-pauses": 1, // sem mudança
  "call-center-agents": 2,
  queues: 1, // sem mudança
  "queue-members": 2,
  "queue-sla": 1, // sem mudança
  "monitoring-active-agents": 1, // sem mudança
  "call-records-incoming": 3,
  "call-records-outgoing": 3,
  "call-records-internal": 3,
  // Reports (Onda 4): derivados dos datasets primários.
  "pbx-analytic-report": 1,
  "pbx-synthetic-report": 1,
  "cc-analytic-report": 1,
  "cc-synthetic-report": 1,
  "cc-operational-report": 1,
  "cc-pauses-report": 1,
  "cc-unlocks-report": 1,
};

const factories: Record<string, FactoryFn> = {
  "home-departments": () => mockHomeDepartmentsRaw(),
  "home-projects": () => mockHomeProjectsRaw(),
  "pbx-dashboard": () => mockPbxDashboardRaw(),
  "call-center-dashboard": () => mockCallCenterDashboardRaw(),
  "queues-overview": () => mockQueuesRaw(),
  "call-records-overview": () => mockCallRecordsRaw(),
  "phone-list": (opts) => phoneListFactory(opts),
  "system-users": (opts) => systemUsersFactory(opts),
  "pbx-departments": (opts) => pbxDepartmentsFactory(opts),
  "pbx-extensions": (opts) => pbxExtensionsFactory(opts),
  "call-center-projects": (opts) => callCenterProjectsFactory(opts),
  "call-center-pauses": (opts) => callCenterPausesFactory(opts),
  "call-center-agents": (opts) => callCenterAgentsFactory(opts),
  queues: (opts) => queuesFactory(opts),
  "queue-members": (opts) => queueMembersFactory(opts),
  "queue-sla": (opts) => queueSlaFactory(opts),
  "monitoring-active-agents": (opts) => monitoringActiveAgentsFactory(opts),
  "call-records-incoming": (opts) => callRecordsIncomingFactory(opts),
  "call-records-outgoing": (opts) => callRecordsOutgoingFactory(opts),
  "call-records-internal": (opts) => callRecordsInternalFactory(opts),
  "pbx-analytic-report": (opts) => pbxAnalyticReportFactory(opts),
  "pbx-synthetic-report": (opts) => pbxSyntheticReportFactory(opts),
  "cc-analytic-report": (opts) => ccAnalyticReportFactory(opts),
  "cc-synthetic-report": (opts) => ccSyntheticReportFactory(opts),
  "cc-operational-report": (opts) => ccOperationalReportFactory(opts),
  "cc-pauses-report": (opts) => ccPausesReportFactory(opts),
  "cc-unlocks-report": (opts) => ccUnlocksReportFactory(opts),
};

export function factoryFor(key: string): FactoryFn | null {
  return factories[key] ?? null;
}

export function registerFactory(
  key: string,
  fn: FactoryFn,
  version: number,
): void {
  factories[key] = fn;
  FACTORY_VERSIONS[key] = version;
}
