/**
 * Modulo Common
 *
 * Componentes compartilhados entre modulos: header, loading, empty state, filtros.
 */

export { PageHeader } from "./page-header";
export { PageLoading } from "./page-loading";
export { EmptyState } from "./empty-state";
export { ErrorMessage } from "./error-message";
export { StatusBadge, CallTypeBadge } from "./status-badge";
export { DialerQueueBadge } from "./dialer-queue-badge";
export { queueFilterOptions } from "./queue-filter-options";
// Player/download de gravação — compartilhados (Registros + relatórios analíticos).
export { AudioPlayer } from "./audio-player";
export { AudioPlayButton } from "./audio-play-button";
export { AudioDownloadButton } from "./audio-download-button";
// Resumos agregados — compartilhados (Departamento / Projeto / Fila).
export { LiveStatusBadge } from "./live-status-badge";
export { MembersRankingTable } from "./members-ranking-table";
export type { MemberRankRow, MemberMetricColumn } from "./members-ranking-table";
export { StatCard } from "./stat-card";
export { WaitingCallsSection } from "./waiting-calls-section";
export type { WaitingCallEntry } from "./waiting-calls-section";
export { ActiveStatusPill } from "./active-status-pill";
