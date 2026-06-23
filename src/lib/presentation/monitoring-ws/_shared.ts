/**
 * Helpers puros compartilhados pelos mocks de WS de monitoramento
 * (mock-panel, mock-queues, seed). Sem estado.
 *
 * @module lib/presentation/monitoring-ws/_shared
 */

export function randomCallerId(): string {
  const ddd = 11;
  const num = Math.floor(900000000 + Math.random() * 99999999);
  return `${ddd}${num}`;
}

export function randomChannel(ext: string): string {
  const id = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, "0");
  return `SIP/${ext}-${id}`;
}

export function nextUniqueid(): string {
  const sec = Math.floor(Date.now() / 1000);
  const tail = Math.floor(Math.random() * 100000)
    .toString()
    .padStart(5, "0");
  return `${sec}.${tail}`;
}

export function isoNow(offsetSec = 0): string {
  return new Date(Date.now() + offsetSec * 1000).toISOString();
}
