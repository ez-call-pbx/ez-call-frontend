/**
 * Tabs — Componente catalogado de abas
 *
 * Wrapper sobre `@/components/ui/tabs` (Radix) com duas variantes visuais:
 *
 * - **`underline`** (default): borda inferior na aba ativa. Usado em páginas
 *   de detalhe (ex.: AgentDetailTabs — Dados / Eventos / Chamadas).
 * - **`pill`**: fundo arredondado preenchido. Usado em filtros tipo
 *   "Todos / Ativos / Inativos".
 *
 * Compound API:
 *   <Tabs defaultValue="info" variant="underline">
 *     <Tabs.List>
 *       <Tabs.Trigger value="info">Dados</Tabs.Trigger>
 *       <Tabs.Trigger value="timeline">Timeline</Tabs.Trigger>
 *     </Tabs.List>
 *     <Tabs.Content value="info">...</Tabs.Content>
 *     <Tabs.Content value="timeline">...</Tabs.Content>
 *   </Tabs>
 *
 * A variante é propagada via React Context para os triggers — não precisa
 * repetir `variant` em cada `<Tabs.Trigger>`.
 *
 * @module components/Tabs
 */

"use client";

import * as React from "react";
import {
  Tabs as TabsUI,
  TabsContent as TabsContentUI,
  TabsList as TabsListUI,
  TabsTrigger as TabsTriggerUI,
} from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

// ── Variantes ───────────────────────────────────────────────────────────────

export type TabsVariant = "underline" | "pill";

const variantStyles: Record<
  TabsVariant,
  { list: string; trigger: string }
> = {
  underline: {
    list: "bg-transparent p-0 h-auto gap-0 rounded-none",
    trigger: cn(
      "data-[state=active]:bg-transparent data-[state=active]:shadow-none",
      "data-[state=active]:border-b-2 data-[state=active]:border-primary",
      "data-[state=active]:text-foreground",
      "rounded-none py-4 px-4 border-b-2 border-transparent",
      "text-muted-foreground hover:text-foreground transition-colors",
    ),
  },
  pill: {
    list: "bg-secondary p-1 h-auto rounded-lg gap-1",
    trigger: cn(
      "data-[state=active]:bg-card data-[state=active]:text-primary",
      "data-[state=active]:shadow-sm",
      "rounded-md px-3 py-1.5 text-sm font-medium",
      "text-muted-foreground hover:text-foreground transition-colors",
    ),
  },
};

// ── Context ─────────────────────────────────────────────────────────────────

const TabsVariantContext = React.createContext<TabsVariant>("underline");

// ── Root ────────────────────────────────────────────────────────────────────

interface TabsProps extends React.ComponentProps<typeof TabsUI> {
  /** Estilo visual das abas. Default: `"underline"`. */
  variant?: TabsVariant;
}

function TabsRoot({ variant = "underline", ...props }: TabsProps) {
  return (
    <TabsVariantContext.Provider value={variant}>
      <TabsUI {...props} />
    </TabsVariantContext.Provider>
  );
}

// ── List ────────────────────────────────────────────────────────────────────

function List({
  className,
  ...props
}: React.ComponentProps<typeof TabsListUI>) {
  const variant = React.useContext(TabsVariantContext);
  return (
    <TabsListUI
      className={cn(variantStyles[variant].list, className)}
      {...props}
    />
  );
}

// ── Trigger ─────────────────────────────────────────────────────────────────

function Trigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsTriggerUI>) {
  const variant = React.useContext(TabsVariantContext);
  return (
    <TabsTriggerUI
      className={cn(variantStyles[variant].trigger, className)}
      {...props}
    />
  );
}

// ── Content ─────────────────────────────────────────────────────────────────

function Content({
  className,
  ...props
}: React.ComponentProps<typeof TabsContentUI>) {
  return <TabsContentUI className={cn("mt-0", className)} {...props} />;
}

// ── Compound export ─────────────────────────────────────────────────────────

export const Tabs = Object.assign(TabsRoot, {
  List,
  Trigger,
  Content,
});

export default Tabs;
