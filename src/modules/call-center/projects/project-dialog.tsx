/**
 * ProjectDialog
 *
 * Diálogo de criação/edição de projetos do Call Center.
 *
 * @module modules/call-center/projects/project-dialog
 */

"use client";

import { useState } from "react";
import { Dialog } from "@/components/Dialog";
import { Button } from "@/components/Button";
import Loading from "@/components/Loading";
import { useCcProjects } from "@/hooks/use-call-center";
import { toast } from "@/lib/toast";
import { ProjectForm } from "./project-form";
import type { ProjectFormValues } from "./project-validation";
import type { Project } from "@/types/call-center";

interface ProjectDialogProps {
  open: boolean;
  projectId: string | null;
  onOpenChange: (open: boolean) => void;
}

export function ProjectDialog({
  open,
  projectId,
  onOpenChange,
}: ProjectDialogProps) {
  const { useProject, createAction, updateAction } = useCcProjects();
  const { data: project, isLoading: loadingProject } = useProject(
    projectId ?? null,
  );
  const [isLoading, setIsLoading] = useState(false);

  const isEditing = !!projectId;
  const title = isEditing ? "Editar Projeto" : "Novo Projeto";
  const formId = `project-form-${projectId ?? "new"}`;

  const handleSubmit = async (data: ProjectFormValues) => {
    setIsLoading(true);
    try {
      if (isEditing && projectId) {
        await updateAction(projectId, data);
        toast("Projeto atualizado.", "success");
      } else {
        await createAction(data);
        toast("Projeto criado.", "success");
      }
      onOpenChange(false);
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao salvar projeto.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const proj = project as Project | undefined;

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
            {isEditing ? "Salvar" : "Criar Projeto"}
          </Button>
        </>
      }
    >
      {loadingProject ? (
        <div className="flex items-center justify-center py-8">
          <Loading />
        </div>
      ) : (
        <ProjectForm
          formId={formId}
          mode={isEditing ? "update" : "create"}
          defaultValues={
            proj
              ? {
                  name: proj.name,
                  active: proj.active,
                  pauses: proj.pauses ?? [],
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
