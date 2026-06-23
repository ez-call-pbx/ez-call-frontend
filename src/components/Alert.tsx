"use client";

import React from "react";
import { Dialog } from "./Dialog";
import { Button } from "./Button";
import { AlertCircle, CheckCircle2, Info, XCircle } from "lucide-react";

interface AlertProps {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  type?: "info" | "success" | "warning" | "error";
  confirmText?: string;
}

export const Alert: React.FC<AlertProps> = ({
  open,
  onClose,
  title,
  message,
  type = "info",
  confirmText = "OK",
}) => {
  const icons = {
    info: <Info className="h-5 w-5 text-blue-600 dark:text-blue-400" />,
    success: (
      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
    ),
    warning: (
      <AlertCircle className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
    ),
    error: <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" />,
  };

  const iconBgColors = {
    info: "bg-blue-50 dark:bg-blue-950/30",
    success: "bg-emerald-50 dark:bg-emerald-950/30",
    warning: "bg-yellow-50 dark:bg-yellow-950/30",
    error: "bg-red-50 dark:bg-red-950/30",
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={title}
      maxWidth="sm"
      footer={
        <Button onClick={onClose} variant="primary" size="md">
          {confirmText}
        </Button>
      }
    >
      <div className="flex items-start gap-4">
        <div className={`${iconBgColors[type]} p-2 rounded-lg flex-shrink-0`}>
          {icons[type]}
        </div>
        <p className="text-sm text-foreground flex-1">{message}</p>
      </div>
    </Dialog>
  );
};
