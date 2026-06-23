"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { Loader2, PhoneOff, LogOut, Pause, Unlock } from "lucide-react";
import { Button } from "@/components/Button";
import { monitoringApi } from "@/lib/api/monitoring";
import { UnlockModal } from "./unlock-modal";

interface SupervisorActionsProps {
  agentId: string;
  extension: string;
  isLogged: boolean;
  hasEvent: boolean;
  channel?: string;
  hasUnlockRequest: boolean;
}

export function SupervisorActions({
  agentId,
  isLogged,
  hasEvent,
  channel,
  hasUnlockRequest,
}: SupervisorActionsProps) {
  const [loadingUnpause, setLoadingUnpause] = useState(false);
  const [loadingLogout, setLoadingLogout] = useState(false);
  const [loadingHangup, setLoadingHangup] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);

  const handleUnpause = async () => {
    setLoadingUnpause(true);
    try {
      const res = await monitoringApi.unpause({ agent_id: agentId });
      if (res.error) {
        toast(res.error, "error");
      } else {
        toast("Pausa removida.", "success");
      }
    } finally {
      setLoadingUnpause(false);
    }
  };

  const handleLogout = async () => {
    setLoadingLogout(true);
    try {
      const res = await monitoringApi.logout({ agent_id: agentId });
      if (res.error) {
        toast(res.error, "error");
      } else {
        toast("Agente deslogado.", "success");
      }
    } finally {
      setLoadingLogout(false);
    }
  };

  const handleHangup = async () => {
    if (!channel) return;
    setLoadingHangup(true);
    try {
      const res = await monitoringApi.hangup({ channel });
      if (res.error) {
        toast(res.error, "error");
      } else {
        toast("Chamada encerrada.", "success");
      }
    } finally {
      setLoadingHangup(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={handleUnpause}
          disabled={!hasEvent || loadingUnpause}
          title="Remover Pausa"
        >
          {loadingUnpause ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Pause className="h-3 w-3" />
          )}
          Remover Pausa
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleLogout}
          disabled={!isLogged || loadingLogout}
          title="Deslogar"
        >
          {loadingLogout ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <LogOut className="h-3 w-3" />
          )}
          Deslogar
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleHangup}
          disabled={!channel || loadingHangup}
          title="Desligar Chamada"
        >
          {loadingHangup ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <PhoneOff className="h-3 w-3" />
          )}
          Desligar Chamada
        </Button>

        <Button
          variant={hasUnlockRequest ? "primary" : "secondary"}
          size="sm"
          onClick={() => setUnlockOpen(true)}
          title="Desbloquear"
        >
          <Unlock className="h-3 w-3" />
          Desbloquear
        </Button>
      </div>

      <UnlockModal
        open={unlockOpen}
        onOpenChange={setUnlockOpen}
        agentId={agentId}
      />
    </>
  );
}
