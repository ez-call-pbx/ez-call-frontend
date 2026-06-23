import { ApiService, withPresentation } from "./base";
import type { PhoneContact, PhoneContactCreatePayload, PhoneContactUpdatePayload } from "@/types/phone-list";
import type { ApiListResponse } from "@/types/common";

class PhoneListApiService extends ApiService {
  async list(params: string) {
    const fullPath = `/phone-list/?${params}`;
    return withPresentation<ApiListResponse<PhoneContact>>(
      () => this.get<ApiListResponse<PhoneContact>>(fullPath),
      fullPath,
      "get",
    );
  }

  async getContact(id: string) {
    // Backend registra `/phone-list/{id}` SEM barra final — adicionar a barra
    // resulta em 404. Idem update/remove.
    return withPresentation<PhoneContact>(
      () => this.get<PhoneContact>(`/phone-list/${id}`),
      `/phone-list/${id}`,
      "get",
    );
  }

  async create(data: PhoneContactCreatePayload) {
    return withPresentation<PhoneContact>(
      () => this.post<PhoneContact>("/phone-list/", data),
      "/phone-list/",
      "post",
      data,
    );
  }

  async update(id: string, data: PhoneContactUpdatePayload) {
    return withPresentation<PhoneContact>(
      () => this.put<PhoneContact>(`/phone-list/${id}`, data),
      `/phone-list/${id}`,
      "put",
      data,
    );
  }

  async remove(id: string) {
    return withPresentation<void>(
      () => this.delete<void>(`/phone-list/${id}`),
      `/phone-list/${id}`,
      "delete",
    );
  }
}

export const phoneListApi = new PhoneListApiService();
