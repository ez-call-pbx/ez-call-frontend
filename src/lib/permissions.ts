/**
 * Áreas de acesso — espelho TS do App/Config/permissions.php.
 *
 * O EzCall usa autorização por ÁREA (módulo lógico), não por verbo.
 * Granularidade fina não se justifica porque as roles são fixas e definidas
 * internamente — não há tenant configurando combinações.
 *
 * Se um dia precisar restringir uma AÇÃO específica dentro de uma área, criar
 * uma chave nova (ex: "callcenter.delete") e aplicar pontualmente, sem mexer
 * no resto do sistema.
 *
 * @module lib/permissions
 */

export const PERMISSIONS = {
  ADMIN: "admin",
  SYSTEM: "system",
  RELOAD: "reload",
  CALLCENTER: "callcenter",
  PBX: "pbx",
  QUEUES: "queues",
  MONITOR: "monitor",
  REPORTS: "reports",
  FLOWS: "flows",
  INTEGRATIONS: "integrations",
  PHONE_LIST: "phone-list",
  DIALER: "dialer",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
