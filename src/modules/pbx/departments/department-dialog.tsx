/**
 * DepartmentDialog
 *
 * Diálogo de criação/edição de departamentos do PABX.
 *
 * @module modules/pbx/departments/department-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { usePbxDepartments } from "@/hooks/use-pbx";
import { toast } from "@/lib/toast";
import { DepartmentForm } from "./department-form";
import type { DepartmentFormValues } from "./department-validation";
import type { Department } from "@/types/pbx";

interface DepartmentDialogProps {
  open: boolean;
  departmentId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function DepartmentDialog({
  open,
  departmentId,
  onOpenChange,
}: DepartmentDialogProps) {
  const { useDepartment, createAction, updateAction } = usePbxDepartments();
  const { data: department, isLoading: loadingDepartment } = useDepartment(
    departmentId ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!departmentId;
  const title = isEditing ? "Editar Departamento" : "Novo Departamento";
  const formId = `department-form-${departmentId ?? "new"}`;

  const handleSubmit = async (data: DepartmentFormValues) => {
    setIsLoading(true);
    try {
      if (isEditing && departmentId) {
        await updateAction(departmentId, data);
        toast("Departamento atualizado.", "success");
      } else {
        await createAction(data);
        toast("Departamento criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar departamento.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const dept = department as Department | undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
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
            disabled={isLoading}
          >
            {isEditing ? "Salvar" : "Criar Departamento"}
          </Button>
        </>
      }
    >
      {loadingDepartment ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <DepartmentForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={
            dept
              ? {
                  name: dept.name,
                  active: dept.active,
                }
              : undefined
          }
          onSubmit={handleSubmit}
          onCancel={() => onOpenChange(false)}
          isLoading={isLoading}
        />
      )}
    </Dialog>
  );
}
