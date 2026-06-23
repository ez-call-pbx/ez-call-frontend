/**
 * Presentation Mode — Validation schemas registry
 *
 * Zod schemas por dataset, espelhando validações do backend Slim para
 * que mutations falhem como falhariam em produção.
 *
 * @module lib/presentation/schemas
 */

import { teamCreateSchema, teamUpdateSchema } from "./team";
import { phoneListCreateSchema, phoneListUpdateSchema } from "./phone-list";
import { systemUsersCreateSchema, systemUsersUpdateSchema } from "./system-users";
import { pbxDepartmentsCreateSchema, pbxDepartmentsUpdateSchema } from "./pbx-departments";
import { pbxExtensionsCreateSchema, pbxExtensionsUpdateSchema } from "./pbx-extensions";
import {
  callCenterProjectsCreateSchema,
  callCenterProjectsUpdateSchema,
} from "./call-center-projects";
import {
  callCenterPausesCreateSchema,
  callCenterPausesUpdateSchema,
} from "./call-center-pauses";
import {
  callCenterAgentsCreateSchema,
  callCenterAgentsUpdateSchema,
} from "./call-center-agents";

export type ValidationResult =
  | { ok: true }
  | { ok: false; message: string };

export function validateForDataset(
  datasetKey: string,
  kind: "create" | "update",
  body: unknown,
): ValidationResult {
  if (datasetKey === "team") {
    const schema = kind === "create" ? teamCreateSchema : teamUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "phone-list") {
    const schema = kind === "create" ? phoneListCreateSchema : phoneListUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "system-users") {
    const schema = kind === "create" ? systemUsersCreateSchema : systemUsersUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "pbx-departments") {
    const schema = kind === "create" ? pbxDepartmentsCreateSchema : pbxDepartmentsUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "pbx-extensions") {
    const schema = kind === "create" ? pbxExtensionsCreateSchema : pbxExtensionsUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "call-center-projects") {
    const schema =
      kind === "create"
        ? callCenterProjectsCreateSchema
        : callCenterProjectsUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "call-center-pauses") {
    const schema =
      kind === "create"
        ? callCenterPausesCreateSchema
        : callCenterPausesUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  if (datasetKey === "call-center-agents") {
    const schema =
      kind === "create"
        ? callCenterAgentsCreateSchema
        : callCenterAgentsUpdateSchema;
    const r = schema.safeParse(body);
    if (!r.success) {
      return {
        ok: false,
        message: r.error.issues.map((i) => i.message).join("; "),
      };
    }
  }
  return { ok: true };
}
