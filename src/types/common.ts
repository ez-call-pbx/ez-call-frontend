/**
 * Tipos comuns
 */

export interface Location {
  latitude: string;
  longitude: string;
  city?: string;
}

export type IDateValue = string | number | null;

export type IPaymentCard = {
  id: string;
  cardType: string;
  primary?: boolean;
  cardNumber: string;
};

// ─── EzCall API & Pagination Types ───────────────────────────────────────────

export interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ApiListResponse<T> {
  data: T[];
  pagination: PaginationState;
}

export type SortOrder = "ASC" | "DESC";
