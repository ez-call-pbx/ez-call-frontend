/**
 * DiscadorCampanhaDetalhe — página de detalhe da campanha.
 *
 * Header rico (nome, status, metadados, ações primárias) + 5 abas internas:
 *   - Visão geral (PR-A4 — implementada)
 *   - Agentes (PR-A6 — placeholder)
 *   - Tabulações (PR-A5 — placeholder)
 *   - Campos dinâmicos (PR-A5 — placeholder)
 *   - Mailing (PR-A7 + A8 — placeholder)
 *
 * @module views/DiscadorCampanhaDetalhe
 */

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Headphones,
  ListChecks,
  FormInput,
  Mail,
  Play,
  Pause,
  Undo2,
  Users,
  Recycle,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/Button";
import { Tabs } from "@/components/Tabs";
import { Tooltip } from "@/components/Tooltip";
import { toast } from "@/lib/toast";
import { useDialerCampaigns } from "@/hooks/use-dialer-campaigns";
import { TabOverview } from "@/modules/dialer/campaign-detail/tab-overview";
import { TabAgents } from "@/modules/dialer/campaign-detail/tab-agents";
import { TabDispositions } from "@/modules/dialer/campaign-detail/tab-dispositions";
import { TabFields } from "@/modules/dialer/campaign-detail/tab-fields";
import { TabMailing } from "@/modules/dialer/campaign-detail/tab-mailing";
import { TabLeads } from "@/modules/dialer/campaign-detail/tab-leads";
import { TabRecycles } from "@/modules/dialer/campaign-detail/tab-recycles";
import type { Campaign, CampaignStatus, DialerType } from "@/types/dialer";

const STATUS_TO_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  FINISHED: "Finalizada",
  ARCHIVED: "Arquivada",
};

const STATUS_TO_CLASSES: Record<CampaignStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400",
  ACTIVE:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  PAUSED:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  FINISHED: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  ARCHIVED: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
};

// Rótulos semânticos do tipo de discador (a constante do banco não vai à tela).
const DIALER_TYPE_TO_LABEL: Record<DialerType, string> = {
  PREDICTIVE: "Preditivo",
  AUTOMATIC: "Automático",
  URA: "URA",
};

interface DiscadorCampanhaDetalheProps {
  campaignId: string;
}

export default function DiscadorCampanhaDetalhe({
  campaignId,
}: DiscadorCampanhaDetalheProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { useCampaign, changeStatusAction } = useDialerCampaigns();
  const {
    data: campaignRaw,
    isLoading,
    error,
  } = useCampaign(campaignId, {
    // O nº de leads muda fora desta tela: mailing importado por worker assíncrono,
    // remoção de lead/lista, reciclagem. Revalida a cada 5s ENQUANTO a campanha está
    // em DRAFT/PAUSED (onde o botão Ativar aparece) para o gate de "0 leads" refletir
    // adição E remoção. Para sozinho quando vira ACTIVE/ARCHIVED.
    refreshInterval: (latest) =>
      latest && (latest.status === "DRAFT" || latest.status === "PAUSED")
        ? 5000
        : 0,
  });
  const campaign = campaignRaw as Campaign | undefined;

  // Aba Agentes (vínculo `dialer_campaign_agents`): AUTOMÁTICO disca 1:1 para o ramal vinculado;
  // PREDITIVO agora TAMBÉM vincula agentes — eles são a fonte dos membros da fila-suporte
  // (900090<id>) criada/gerida automaticamente pela API (DialerQueueService::syncMembers).
  // URA roteia em massa por fluxo, sem vínculo de agentes. (2026-06-15)
  const dialerType = campaign?.settings?.dialer_type;
  const showDispositions = true; //remover isso
  const showAgents = dialerType === "AUTOMATIC" || dialerType === "PREDICTIVE";

  const VALID_TABS = [
    "overview",
    ...(showAgents ? ["agents"] : []),
    ...(showDispositions ? ["dispositions"] : []),
    "fields",
    "mailing",
    "leads",
    "recycles",
  ];
  const tabParam = searchParams.get("tab");
  const activeTab = VALID_TABS.includes(tabParam ?? "")
    ? (tabParam as string)
    : "overview";
  // Troca de aba via shallow update NATIVO (history.replaceState), NÃO router.replace.
  // Esta rota é `● SSG` (tem generateStaticParams — exigido pelo build demo
  // `output: export`). Numa rota SSG, o `router.replace` de um search param degrada,
  // SÓ EM PRODUÇÃO, para um RELOAD de página inteira: o reload reaterrissa na URL
  // pré-clique (`?tab=agents`), prendendo o usuário na aba Agentes. Em dev não aparece
  // (tudo é renderizado dinamicamente). O `window.history.replaceState` atualiza o
  // `?tab=` e sincroniza com `useSearchParams` SEM navegação do Next (padrão oficial
  // de shallow routing) — a aba troca client-side, sem reload, e o deep-link/Central
  // de Ajuda continuam lendo o `?tab=` da URL.
  const goToTab = (v: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", v);
    // URL RELATIVA (só a query): preserva o pathname atual INCLUINDO o basePath
    // `/ezcall` em prod. Não usar `${pathname}?...` — `usePathname()` devolve o path
    // SEM basePath e o history.replaceState (≠ router.replace) NÃO o reanexa, o que
    // apagaria o `/ezcall` da URL.
    window.history.replaceState(null, "", `?${params.toString()}`);
  };

  // Ação primária varia conforme status atual
  const handleStatusChange = async (next: CampaignStatus) => {
    try {
      await changeStatusAction(campaignId, next);
      const msg: Partial<Record<CampaignStatus, string>> = {
        ACTIVE: "Campanha ativada.",
        PAUSED: "Campanha pausada.",
        DRAFT: "Campanha restaurada para rascunho.",
      };
      toast(msg[next] ?? "Status atualizado.", "success");
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Erro ao alterar status.",
        "error",
      );
    }
  };

  const renderStatusButton = () => {
    if (!campaign) return null;
    if (campaign.status === "ACTIVE") {
      return (
        <div className="p-2 justify-center items-center rounded-full flex bg-orange-200 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400">
          <span className="px-2 text-sm">Pausar</span>
          <Button
            variant="ghost"
            size="md"
            className="rounded-full bg-orange-300 dark:bg-orange-900/30 dark:text-orange-400 text-orange-800 hover:bg-orange-500 hover:text-orange-800 dark:hover:text-orange dark:hover:bg-orange-800"
            onClick={() => handleStatusChange("PAUSED")}
          >
            <Pause size={16} />
          </Button>
        </div>
      );
    }
    if (campaign.status === "DRAFT" || campaign.status === "PAUSED") {
      // Campanha vazia não ativa: sem leads o dialer não tem o que discar. O backend
      // (status →ACTIVE) bloqueia com 422; aqui desabilitamos o botão + explicamos o porquê.
      const noLeads = (campaign.leads_count ?? 0) === 0;
      return (
        <Tooltip
          content={
            noLeads
              ? "Adicione ao menos um lead (mailing) para ativar a campanha."
              : ""
          }
        >
          <div
            className={`p-2 justify-center items-center rounded-full flex bg-green-200 text-green-800 dark:bg-green-900/30 dark:text-green-400 ${noLeads ? "opacity-60" : ""}`}
          >
            <span className="px-2 text-sm">
              {campaign.status === "DRAFT" ? "Ativar campanha" : "Retomar"}
            </span>
            <Button
              variant="ghost"
              size="md"
              disabled={noLeads}
              className="rounded-full bg-green-300 dark:bg-green-900/30 dark:text-green-400 text-green-800 hover:bg-green-500  hover:text-green-800 dark:hover:text-green dark:hover:bg-green-800"
              onClick={() => handleStatusChange("ACTIVE")}
            >
              <Play size={16} />
            </Button>
          </div>
        </Tooltip>
      );
    }
    if (campaign.status === "ARCHIVED") {
      return (
        <div className="p-2 justify-center items-center rounded-full flex bg-blue-200 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
          <span className="px-2 text-sm">Restaurar</span>
          <Button
            variant="ghost"
            size="md"
            className="rounded-full bg-blue-300 dark:bg-blue-900/30 dark:text-blue-400 text-blue-800 hover:bg-blue-500 hover:text-blue-800 dark:hover:text-blue dark:hover:bg-blue-800"
            onClick={() => handleStatusChange("DRAFT")}
          >
            <Undo2 size={16} />
          </Button>
        </div>
      );
    }
    return null;
  };

  // Ação primária do header: apenas a ação de status. A reciclagem migrou para
  // a aba "Reciclagens" (botão Reciclar dentro do TabRecycles).
  const renderHeaderActions = () => {
    if (!campaign) return null;
    return (
      <div className="flex items-center gap-2">{renderStatusButton()}</div>
    );
  };

  // ── Subtítulo (chips de metadados) ────────────────────────────────────
  const renderMetadata = () => {
    if (!campaign) return null;
    return (
      <div className="flex flex-wrap items-center gap-2 mt-1">
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_TO_CLASSES[campaign.status]}`}
        >
          {STATUS_TO_LABEL[campaign.status]}
        </span>

        {campaign.settings && (
          <span className="text-xs text-muted-foreground">
            Agressividade{" "}
            <strong className="text-foreground">
              {campaign.settings.aggressiveness_level}
            </strong>
          </span>
        )}
        {campaign.settings?.dialer_type && (
          <span className="text-xs text-muted-foreground">
            Tipo{" "}
            <strong className="text-foreground">
              {DIALER_TYPE_TO_LABEL[campaign.settings.dialer_type] ??
                campaign.settings.dialer_type}
            </strong>
          </span>
        )}
      </div>
    );
  };

  // ── Loading / error guards ────────────────────────────────────────────
  if (error) {
    return (
      <>
        <PageHeader
          title="Campanha não encontrada"
          onBack={() => router.push("/dialer/campaigns")}
        />
        <div className="py-8 text-center text-sm text-muted-foreground">
          Não foi possível carregar esta campanha. Volte para a lista e tente
          novamente.
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={campaign?.name ?? "Campanha"}
        isLoading={isLoading || !campaign}
        onBack={() => router.push("/dialer/campaigns")}
        actions={renderHeaderActions()}
      />

      {/* Metadados abaixo do título (chips de status + fila + pacing) */}
      <div className="-mt-2 mb-4">{renderMetadata()}</div>

      <Tabs value={activeTab} onValueChange={goToTab} variant="pill">
        <Tabs.List className="w-full justify-start">
          <Tabs.Trigger value="overview">
            <LayoutDashboard size={16} className="mr-2" /> Visão geral
          </Tabs.Trigger>
          {showAgents && (
            <Tabs.Trigger value="agents">
              <Headphones size={16} className="mr-2" /> Agentes
            </Tabs.Trigger>
          )}
          {showDispositions && (
            <Tabs.Trigger value="dispositions">
              <ListChecks size={16} className="mr-2" /> Tabulações
            </Tabs.Trigger>
          )}
          <Tabs.Trigger value="fields">
            <FormInput size={16} className="mr-2" /> Campos dinâmicos
          </Tabs.Trigger>
          <Tabs.Trigger value="mailing">
            <Mail size={16} className="mr-2" /> Mailing
          </Tabs.Trigger>
          <Tabs.Trigger value="leads">
            <Users size={16} className="mr-2" /> Leads
          </Tabs.Trigger>
          <Tabs.Trigger value="recycles">
            <Recycle size={16} className="mr-2" /> Reciclagens
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="overview" className="pt-6">
          <TabOverview campaignId={campaignId} />
        </Tabs.Content>
        {showAgents && (
          <Tabs.Content value="agents" className="pt-6">
            <TabAgents campaignId={campaignId} projectId={campaign?.project_id} />
          </Tabs.Content>
        )}
        {showDispositions && (
          <Tabs.Content value="dispositions" className="pt-6">
            <TabDispositions campaignId={campaignId} />
          </Tabs.Content>
        )}
        <Tabs.Content value="fields" className="pt-6">
          <TabFields campaignId={campaignId} />
        </Tabs.Content>
        <Tabs.Content value="mailing" className="pt-6">
          <TabMailing campaignId={campaignId} />
        </Tabs.Content>
        <Tabs.Content value="leads" className="pt-6">
          <TabLeads campaignId={campaignId} />
        </Tabs.Content>
        <Tabs.Content value="recycles" className="pt-6">
          <TabRecycles campaignId={campaignId} />
        </Tabs.Content>
      </Tabs>
    </>
  );
}
