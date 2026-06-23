/**
 * PhoneListDialog (operator)
 *
 * Diálogo de consulta à lista telefônica a partir do painel do operador.
 *
 * @module modules/operator/phone-list-dialog
 */

"use client";

import { Phone, User, BookOpen } from "lucide-react";
import { Dialog } from "@/components/Dialog";
import { usePhoneList } from "@/hooks/use-operator";
import Loading from "@/components/Loading";
import { EmptyState } from "@/modules/common";

interface PhoneListDialogProps {
  open: boolean;
  onClose: () => void;
}

export function PhoneListDialog({ open, onClose }: PhoneListDialogProps) {
  // Só busca a lista quando o modal está aberto. SWR mantém o cache, então
  // reabrir no mesmo ciclo de sessão não re-bate no backend (deduping 60s).
  const { data: contacts, isLoading } = usePhoneList(open);

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title="Lista Telefônica"
      maxWidth="3xl"
    >
      {isLoading ? (
        <div className="flex items-center justify-center h-40">
          <Loading />
        </div>
      ) : contacts.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Lista vazia"
          description="Nenhum contato disponível no momento."
          compact
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {contacts.map((contact) => (
            <div
              key={contact.extension ?? contact.name}
              className="flex items-start gap-3 p-3 rounded-xl border border-border bg-secondary/30 hover:bg-secondary transition-colors"
            >
              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <User size={16} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">
                  {contact.name}
                </p>
                <div className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
                  <Phone size={11} />
                  <span className="font-mono">{contact.extension}</span>
                </div>
                {contact.phone && (
                  <p className="text-xs text-muted-foreground font-mono mt-0.5">
                    {contact.phone}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
