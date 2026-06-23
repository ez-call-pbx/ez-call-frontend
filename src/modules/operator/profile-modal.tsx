/**
 * ProfileModal
 *
 * Modal para o agente editar seu próprio perfil (nome + senha opcional).
 * Espelha o legado em `Pages/Operadores/FormProfile.js`. Endpoint:
 * `PUT /painel-agentes/profile/`. Senha vazia preserva a atual; quando
 * preenchida, exige confirmação igual.
 *
 * @module modules/operator/profile-modal
 */

"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import { agentAuthApi } from "@/lib/api/agent-auth";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

const schema = z
  .object({
    name: z.string().min(3, "Nome deve ter ao menos 3 caracteres"),
    password: z.string().optional(),
    password_confirm: z.string().optional(),
  })
  .refine(
    (data) => {
      // Senha vazia → OK (mantém a atual). Senha preenchida → precisa bater
      // com a confirmação. Mínimo 5 caracteres (espelha legado `minLength=5`).
      if (!data.password) return true;
      if (data.password.length < 5) return false;
      return data.password === data.password_confirm;
    },
    {
      message: "Senha deve ter ao menos 5 caracteres e bater com a confirmação",
      path: ["password_confirm"],
    },
  );

type FormValues = z.infer<typeof schema>;

interface ProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nome atual do agente (preenche o campo na abertura). */
  currentName: string;
  /** Callback após sucesso — geralmente refresca o user do AgentAuthProvider. */
  onSaved?: () => void;
}

export function ProfileModal({
  open,
  onOpenChange,
  currentName,
  onSaved,
}: ProfileModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: currentName, password: "", password_confirm: "" },
  });

  // Reset ao reabrir com nome atualizado.
  useEffect(() => {
    if (open) {
      reset({ name: currentName, password: "", password_confirm: "" });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset ao reabrir modal (sync com props externas)
      setServerError(null);
    }
  }, [open, currentName, reset]);

  const onSubmit = async (data: FormValues) => {
    setServerError(null);
    const payload: { name: string; password?: string } = { name: data.name };
    if (data.password) payload.password = data.password;
    const result = await agentAuthApi.updateProfile(payload);
    if (result.error) {
      setServerError(result.error);
      return;
    }
    toast("Perfil atualizado com sucesso", "success");
    onSaved?.();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Meu Perfil"
      maxWidth="sm"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="profile-form"
            variant="primary"
            size="md"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Salvando..." : "Salvar"}
          </Button>
        </>
      }
    >
      <form
        id="profile-form"
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4"
      >
        {serverError && (
          <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm rounded-lg px-3 py-2">
            {serverError}
          </div>
        )}

        <div className="space-y-1">
          <label
            htmlFor="profile-name"
            className="block text-sm font-medium text-foreground"
          >
            Nome
          </label>
          <input
            id="profile-name"
            type="text"
            {...register("name")}
            className={cn(
              "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors",
              errors.name
                ? "border-red-400 focus:border-red-500"
                : "border-border focus:border-primary",
            )}
          />
          {errors.name && (
            <p className="text-xs text-red-500">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-1">
          <label
            htmlFor="profile-password"
            className="block text-sm font-medium text-foreground"
          >
            Nova senha{" "}
            <span className="text-muted-foreground font-normal">
              (opcional)
            </span>
          </label>
          <input
            id="profile-password"
            type="password"
            placeholder="Deixe em branco para manter a atual"
            {...register("password")}
            className={cn(
              "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors",
              errors.password
                ? "border-red-400 focus:border-red-500"
                : "border-border focus:border-primary",
            )}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="profile-password-confirm"
            className="block text-sm font-medium text-foreground"
          >
            Confirmar senha
          </label>
          <input
            id="profile-password-confirm"
            type="password"
            placeholder="Repita a nova senha"
            {...register("password_confirm")}
            className={cn(
              "w-full border rounded-lg px-3 py-2 text-sm bg-background outline-none transition-colors",
              errors.password_confirm
                ? "border-red-400 focus:border-red-500"
                : "border-border focus:border-primary",
            )}
          />
          {errors.password_confirm && (
            <p className="text-xs text-red-500">
              {errors.password_confirm.message}
            </p>
          )}
        </div>
      </form>
    </Dialog>
  );
}
