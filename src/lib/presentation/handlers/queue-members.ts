/**
 * Special handler — Queue Members
 *
 * Caminhos nested do tipo /queues/:extension/members/ não se encaixam no
 * CRUD genérico. Este handler resolve membros via a factory queue-members,
 * filtrados pela extension.
 *
 * @module lib/presentation/handlers/queue-members
 */

import type { ApiResponse } from "@/lib/api/base";
import { factoryFor } from "../factories";

const PATTERN = /^\/queues\/([^/?]+)\/members(\/list)?\/?$/;

export async function handleQueueMembersGet<T>(
  path: string,
): Promise<ApiResponse<T> | null> {
  const cleanPath = path.replace(/\?.*$/, "");
  const match = PATTERN.exec(cleanPath);
  if (!match) return null;
  const extension = match[1];
  const isListShape = match[2] === "/list";
  const factory = factoryFor("queue-members");
  if (!factory) return null;
  const allMembers = factory() as Array<{
    extension: string;
    name: string;
    queue_extension: string;
    [k: string]: unknown;
  }>;
  const members = allMembers.filter((m) => m.queue_extension === extension);
  // Convenção do projeto: endpoints `/list/` devolvem só `{value, label}`.
  // Já o path `/members/` (consumido por `lib/api/queues.ts`) devolve o
  // shape completo do member.
  const payload = isListShape
    ? members.map((m) => ({ value: m.extension, label: m.name }))
    : members;
  console.debug(
    `[demo] GET ${path} → ${members.length} members of queue ${extension}`,
  );
  return { data: payload as unknown as T, status: 200 };
}
