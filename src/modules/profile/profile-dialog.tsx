/**
 * ProfileDialog ("Meus dados")
 *
 * Diálogo onde o usuário edita os próprios dados — diferente do
 * `UserDialog` (que admin usa para gerenciar outros). Sem role, módulos,
 * projetos, departamentos ou ativo — apenas dados pessoais.
 *
 * - Carrega o perfil atual via `GET /auth/profile/`.
 * - Salva via `PUT /auth/profile/` e revalida o contexto admin via `mutate()`.
 *
 * @module modules/profile/profile-dialog
 */

"use client";

import { useEffect, useState } from "react";
import useSWR, { mutate as mutateSwr } from "swr";
import { Lock } from "lucide-react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { Form, Input } from "@/components/Form";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { adminAuthApi } from "@/lib/api/auth";
import { toast } from "@/lib/toast";
import { PASSWORD_HINT } from "@/lib/password-policy";
import {
  profileUpdateSchema,
  type ProfileUpdateFormValues,
} from "./profile-validation";
import type { AdminUser } from "@/types/auth";

interface ProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileDialog({ open, onOpenChange }: ProfileDialogProps) {
  const { mutate: refreshAuth } = useAdminAuth();
  const formId = "profile-form";
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Busca perfil completo apenas quando o dialog está aberto.
  const { data: profile, isLoading: loadingProfile } = useSWR<AdminUser | null>(
    open ? "auth/profile" : null,
    async () => {
      const res = await adminAuthApi.getProfile();
      return res.data ?? null;
    },
  );

  // Limpa estado de salvamento e seção de senha ao reabrir.
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset ao reabrir dialog (sync com prop `open`)
      setIsSaving(false);
      setIsChangingPassword(false);
    }
  }, [open]);

  const handleSubmit = async (data: ProfileUpdateFormValues) => {
    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: data.name,
        email: data.email,
        username: data.username,
      };
      // Só envia senha se a seção estiver expandida E o usuário preencheu.
      if (isChangingPassword && data.password && data.password.length > 0) {
        payload.password = data.password;
      }
      const res = await adminAuthApi.updateProfile(
        payload as Partial<AdminUser>,
      );
      if (res.error) {
        toast(res.error, "error");
        return;
      }
      toast("Dados atualizados com sucesso.", "success");
      await mutateSwr("auth/profile");
      await refreshAuth();
      onOpenChange(false);
    } finally {
      setIsSaving(false);
    }
  };

  const defaultValues: Partial<ProfileUpdateFormValues> = profile
    ? {
        name: profile.name,
        email: profile.email,
        username: profile.username,
        password: "",
        passwordConfirm: "",
      }
    : {};

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Meus dados"
      maxWidth="md"
      footer={
        <>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            variant="secondary"
            size="md"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            disabled={isSaving || loadingProfile}
          >
            {isSaving ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      {loadingProfile || !profile ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <Form
          id={formId}
          schema={profileUpdateSchema}
          defaultValues={defaultValues}
          onSubmit={(values) => handleSubmit(values as ProfileUpdateFormValues)}
          onCancel={() => onOpenChange(false)}
          isLoading={isSaving}
          showDefaultButtons={false}
          className="space-y-6"
        >
          <div className="space-y-4">
            <Input
              name="name"
              label="Nome"
              required
              placeholder="Nome completo"
            />
            <Input
              name="email"
              label="E-mail"
              required
              type="email"
              placeholder="email@empresa.com"
            />
            <Input
              name="username"
              label="Login"
              required
              placeholder="Login para entrar no sistema"
            />

            {!isChangingPassword ? (
              <Button
                type="button"
                onClick={() => setIsChangingPassword(true)}
                variant="link"
                size="sm"
              >
                <Lock size={14} /> Alterar senha
              </Button>
            ) : (
              <div className="space-y-4 pt-2 border-t border-border animate-fadeIn">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Alterar senha
                  </span>
                  <Button
                    type="button"
                    onClick={() => setIsChangingPassword(false)}
                    variant="ghost"
                    size="sm"
                  >
                    Cancelar
                  </Button>
                </div>
                <Input
                  name="password"
                  label="Nova senha"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  helpTip={PASSWORD_HINT}
                />
                <Input
                  name="passwordConfirm"
                  label="Confirmar senha"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              </div>
            )}
          </div>
        </Form>
      )}
    </Dialog>
  );
}
