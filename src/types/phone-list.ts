export interface PhoneContact {
  id: string;
  name: string;
  extension?: string;
  phone?: string;
  phone1?: string;
  phone2?: string;
  email?: string;
  department?: string;
  description?: string;
  active: boolean;
}

export interface PhoneContactCreatePayload {
  name: string;
  extension: string;
  phone?: string;
  email?: string;
  description?: string;
}

export interface PhoneContactUpdatePayload {
  name: string;
  extension: string;
  phone?: string;
  email?: string;
  description?: string;
}
