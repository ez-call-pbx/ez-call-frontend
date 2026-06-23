"use client";

import useSWR, { mutate as mutateSwr } from "swr";
import { swrFetcher } from "@/lib/swr";
import { phoneListApi } from "@/lib/api/phone-list";
import { useGenericData } from "./use-generic";
import {
  invalidateAllForPrefix,
  invalidateItemForPrefix,
} from "./use-generic-cache";
import type { PhoneContact, PhoneContactCreatePayload, PhoneContactUpdatePayload } from "@/types/phone-list";

// ─── Phone List ──────────────────────────────────────────────

function usePhoneContactsList() {
  return useGenericData<PhoneContact>({
    fetcher: (params) => phoneListApi.list(params),
    cacheKeyPrefix: "phone-list",
    defaultSortBy: "name",
    defaultSortOrder: "ASC",
  });
}

// ─── Phone List Actions ──────────────────────────────────────

function usePhoneContactActions() {
  const usePhoneContact = (id: string | null) =>
    // Backend: `/phone-list/{id}` sem barra final.
    useSWR(id ? `/phone-list/${id}` : null, swrFetcher, {
      revalidateIfStale: true,
    });

  const createAction = async (data: PhoneContactCreatePayload) => {
    const result = await phoneListApi.create(data);
    if (result.error) throw new Error(result.error);
    await invalidateAllForPrefix("phone-list");
    return result.data;
  };

  const updateAction = async (id: string, data: PhoneContactUpdatePayload) => {
    const result = await phoneListApi.update(id, data);
    if (result.error) throw new Error(result.error);
    // Invalida lista E o cache do item (chaves SWR têm formatos diferentes:
    // lista usa `phone-list-...`, item usa `/phone-list/${id}`).
    await invalidateAllForPrefix("phone-list");
    await mutateSwr(`/phone-list/${id}`);
    return result.data;
  };

  const deleteAction = async (id: string) => {
    const result = await phoneListApi.remove(id);
    if (result.error) throw new Error(result.error);
    await invalidateItemForPrefix("phone-list", id);
    await mutateSwr(`/phone-list/${id}`, undefined, false);
  };

  return { usePhoneContact, createAction, updateAction, deleteAction };
}

// ─── Combined Hook ───────────────────────────────────────────

export function usePhoneList() {
  return { ...usePhoneContactsList(), ...usePhoneContactActions() };
}
