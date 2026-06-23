"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "@/lib/toast";
import { Dialog } from "@/components/Dialog";
import { Button, CancelButton } from "@/components/Button";
import { monitoringApi } from "@/lib/api/monitoring";

const schema = z.object({
  reason: z.string().min(20, "Motivo deve ter ao menos 20 caracteres"),
});

type FormValues = z.infer<typeof schema>;

interface UnlockModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agentId: string;
  onUnlocked?: () => void;
}

export function UnlockModal({ open, onOpenChange, agentId, onUnlocked }: UnlockModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });

  const onSubmit = async (values: FormValues) => {
    const res = await monitoringApi.unlock({
      agent_id: agentId,
      reason: values.reason,
    });
    if (res.error) {
      toast(res.error, "error");
    } else {
      toast("Agente desbloqueado.", "success");
      onUnlocked?.();
      reset();
      onOpenChange(false);
    }
  };

  const handleClose = () => {
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleClose}
      title="Remover Bloqueio"
      maxWidth="sm"
      footer={
        <>
          <CancelButton onClick={handleClose} disabled={isSubmitting} />
          <Button
            type="submit"
            form="unlock-form"
            variant="primary"
            size="md"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Desbloqueando..." : "Desbloquear"}
          </Button>
        </>
      }
    >
      <form id="unlock-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="reason"
            className="block text-sm font-medium text-foreground"
          >
            Motivo
          </label>
          <textarea
            id="reason"
            {...register("reason")}
            rows={4}
            placeholder="Informe o motivo do desbloqueio (mín. 20 caracteres)..."
            className="w-full bg-card dark:bg-secondary border border-border dark:border-border rounded-lg p-3 text-sm outline-none resize-none transition-all hover:border-primary dark:hover:border-primary focus:border-primary dark:focus:border-primary"
          />
          {errors.reason && (
            <p className="text-xs text-red-500">{errors.reason.message}</p>
          )}
        </div>
      </form>
    </Dialog>
  );
}
