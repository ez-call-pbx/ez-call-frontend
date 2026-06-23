"use client";

import useSWR, { mutate as mutateSwr } from "swr";
import { swrFetcher } from "@/lib/swr";
import { systemUsersApi } from "@/lib/api/users";
import { useGenericData } from "./use-generic";
import {
  invalidateAllForPrefix,
  invalidateItemForPrefix,
} from "./use-generic-cache";
import type { SystemUser, SystemUserCreatePayload, SystemUserUpdatePayload } from "@/types/user";

// ─── Users List ──────────────────────────────────────────────

function useUsersList() {
  return useGenericData<SystemUser>({
    fetcher: (params) => systemUsersApi.list(params),
    cacheKeyPrefix: "system-users",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

// ─── Users Actions ───────────────────────────────────────────

function useUserActions() {
  const useUser = (id: string | null) =>
    // Backend: `/users/{id}` sem barra final.
    useSWR(id ? `/users/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: SystemUserCreatePayload) => {
    const result = await systemUsersApi.create(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("system-users");
    return result.data;
  };

  const updateAction = async (id: string, data: SystemUserUpdatePayload) => {
    const result = await systemUsersApi.update(id, data);
    if (result.error) throw new Error(result.error);
    // Lista e item têm formatos de chave SWR diferentes — invalidar ambos.
    await invalidateAllForPrefix("system-users");
    await mutateSwr(`/users/${id}`);
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await systemUsersApi.remove(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("system-users", id);
    await mutateSwr(`/users/${id}`, undefined, false);
  };

  return { useUser, createAction, updateAction, deleteAction };
}

// ─── Combined Hook ───────────────────────────────────────────

export function useUsers() {
  return { ...useUsersList(), ...useUserActions() };
}
