/**
 * Call Records — listagens (incoming/outgoing/internal)
 *
 * Gera ~500 registros nas últimas 24h, distribuídos com peso para
 * horário comercial (8h-19h). Cada tipo (incoming/outgoing/internal)
 * tem sua factory dedicada com volume realista.
 *
 * @module lib/presentation/factories/call-records-list
 */

import { makeRng, makePhoneBR, intBetween, pick } from "./common";
import type { CallRecord } from "@/types/call-records";
import { personByExtension, CANONICAL_PROJECTS } from "./_canonical";

const DISPOSITIONS: CallRecord["disposition"][] = [
  "ANSWERED",
  "ANSWERED",
  "ANSWERED",
  "NO ANSWER",
  "BUSY",
  "FAILED",
];

function recentTimestamp(rng: () => number): string {
  // Distribui nas últimas 24h com bias para horário comercial 8h-19h.
  // Sorteia hora primeiro com peso, depois aleatório dentro da hora.
  const hourWeights = [
    1, 1, 1, 1, 1, 2, 4, 8,          // 0-7
    18, 22, 25, 28, 25, 28, 30, 28,  // 8-15 (pico)
    25, 20, 12, 8, 5, 3, 2, 1,       // 16-23
  ];
  const total = hourWeights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  let hour = 0;
  for (let i = 0; i < hourWeights.length; i++) {
    roll -= hourWeights[i];
    if (roll <= 0) {
      hour = i;
      break;
    }
  }
  const now = new Date();
  const baseMs =
    now.getTime() -
    86_400_000 +
    hour * 3_600_000 +
    intBetween(rng, 0, 3_599_999);
  return new Date(baseMs).toISOString().replace("T", " ").slice(0, 19);
}

// Filas canônicas (mesma fonte que queues.ts factory) — usa nome do projeto
// como descritor para que `queue_name` em call-records bata com a listagem
// de filas (que também usa o nome do projeto como descrição).
const QUEUE_EXTENSIONS = ["5001", "5002", "5003", "5004", "5005", "5006", "5007", "5008", "5009", "5010"];

function buildRecord(
  rng: () => number,
  seq: number,
  kind: "INCOMING" | "OUTGOING" | "INTERNAL",
): CallRecord {
  const linkedid = `${Date.now()}.${seq}`;
  // Sorteia ramal entre os 20 primeiros (operadores de CC) e busca nome
  // canônico — garante que o ramal X tenha o mesmo nome em todas as views.
  const ext = String(intBetween(rng, 1001, 1020));
  const person = personByExtension(ext);
  const name = person?.name ?? `Ramal ${ext}`;
  const dst =
    kind === "INTERNAL"
      ? String(intBetween(rng, 1001, 1040))
      : makePhoneBR(rng).replace(/\D/g, "");
  const duration = intBetween(rng, 10, 900);
  const disposition = pick(rng, DISPOSITIONS);
  const billsec = disposition === "ANSWERED" ? duration : 0;
  const record: CallRecord = {
    linkedid,
    uniqueid: `${linkedid}.0`,
    calldate: recentTimestamp(rng),
    extension: ext,
    name,
    dst,
    duration,
    billsec,
    disposition,
  };
  if (kind === "INCOMING" || kind === "OUTGOING") {
    record.type = kind;
  }
  if (rng() > 0.4 && disposition === "ANSWERED") {
    // `queue_id` aponta para a extension da fila (PK no Asterisk), e
    // `queue_name` usa o nome canônico do projeto associado à fila.
    const queueIdx = intBetween(rng, 0, QUEUE_EXTENSIONS.length - 1);
    const queueExt = QUEUE_EXTENSIONS[queueIdx];
    const project = CANONICAL_PROJECTS[queueIdx];
    record.queue_id = queueExt;
    record.queue_name = project?.name ?? `Fila ${queueExt}`;
  }
  // Toda chamada atendida tem gravação (comportamento padrão do EzCall).
  if (disposition === "ANSWERED") {
    record.recordingfile = `rec_${linkedid}.wav`;
  }
  return record;
}

function makeRecords(
  count: number,
  kind: "INCOMING" | "OUTGOING" | "INTERNAL",
  seedOffset: number,
  opts?: { seed?: number },
): CallRecord[] {
  // Cada factory tem seed-offset distinto para gerar conjuntos
  // diferentes mesmo quando o seed do request é o mesmo.
  const rng = makeRng((opts?.seed ?? 42) + seedOffset);
  const items: CallRecord[] = [];
  for (let i = 0; i < count; i++) {
    items.push(buildRecord(rng, i, kind));
  }
  // Ordena por calldate descendente (mais recentes primeiro) — match real backend
  items.sort((a, b) => (a.calldate < b.calldate ? 1 : -1));
  return items;
}

export function callRecordsIncomingFactory(opts?: { seed?: number }) {
  return makeRecords(250, "INCOMING", 0, opts);
}

export function callRecordsOutgoingFactory(opts?: { seed?: number }) {
  return makeRecords(200, "OUTGOING", 1, opts);
}

export function callRecordsInternalFactory(opts?: { seed?: number }) {
  return makeRecords(50, "INTERNAL", 2, opts);
}
