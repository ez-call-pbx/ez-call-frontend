/**
 * UserDialog
 *
 * Diálogo de criação/edição de usuários do sistema.
 *
 * @module modules/users/user-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { useUsers } from "@/hooks/use-users";
import { toast } from "@/lib/toast";
import { UserForm } from "./user-form";
import type { UserCreateFormValues, UserUpdateFormValues } from "./user-validation";
import type { SystemUser } from "@/types/user";

interface UserDialogProps {
  open: boolean;
  userId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function UserDialog({ open, userId, onOpenChange }: UserDialogProps) {
  const { useUser, createAction, updateAction } = useUsers();
  const { data: userRaw, isLoading: loadingUser } = useUser(userId ?? null);
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!userId;
  const title = isEditing ? "Editar Usuário" : "Novo Usuário";
  const formId = `user-form-${userId ?? "new"}`;

  const user = userRaw as SystemUser | undefined;

  const handleSubmit = async (
    data: UserCreateFormValues | UserUpdateFormValues,
  ) => {
    setIsLoading(true);
    try {
      if (isEditing && userId) {
        const updateData = data as UserUpdateFormValues;
        await updateAction(userId, {
          name: updateData.name,
          email: updateData.email,
          username: updateData.username,
          role_id: updateData.role_id,
          password: updateData.password || undefined,
          "password-confirm": updateData.passwordConfirm || undefined,
          active: updateData.active,
          projects: updateData.projects,
          departments: updateData.departments,
        });
        toast("Usuário atualizado.", "success");
      } else {
        const createData = data as UserCreateFormValues;
        await createAction({
          name: createData.name,
          email: createData.email,
          username: createData.username,
          role_id: createData.role_id,
          password: createData.password,
          "password-confirm": createData.passwordConfirm,
          active: createData.active,
          projects: createData.projects,
          departments: createData.departments,
        });
        toast("Usuário criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar usuário.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      maxWidth="2xl"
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
            disabled={isLoading}
          >
            {isEditing ? "Salvar" : "Criar Usuário"}
          </Button>
        </>
      }
    >
      {loadingUser ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <UserForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={
            user
              ? {
                  name: user.name,
                  email: user.email,
                  username: user.username,
                  role_id: String(user.role_id ?? ""),
                  password: "",
                  passwordConfirm: "",
                  active: user.active,
                  projects: (user.projects ?? []).map((p) => String(p.id)),
                  departments: (user.departments ?? []).map((d) =>
                    String(d.id),
                  ),
                }
              : {
                  active: true,
                  projects: [] as string[],
                  departments: [] as string[],
                }
          }
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isLoading={isLoading}
        />
      )}
    </Dialog>
  );
}
