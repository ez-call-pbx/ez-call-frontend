/**
 * Tipos de contato
 */

/**
 * Contato do usuário (organization-user-contact)
 */
export interface Contact {
  id: string;
  name: string;
  phoneNumber: string;
  cpf: string;
  isActive: boolean;
}

/**
 * Contato da organização (contact-organization)
 */
export interface ContactOrganization {
  id: string;
  name: string;
  phoneNumber: string;
  organizationId: string;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/**
 * Payload para atualização de contato (PATCH contact-organization)
 */
export interface UpdateContactManagement {
  name: string;
  phoneNumber: string;
}
