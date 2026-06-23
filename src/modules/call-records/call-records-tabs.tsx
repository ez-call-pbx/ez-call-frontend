/**
 * CallRecordsTabs
 *
 * Navegação por abas (pill, largura total, com ícone) entre os tipos de
 * registro de chamada: Entrada / Saída / Interna. Cada aba é uma ROTA própria
 * (`/call-records/{incoming,outgoing,internal}`) — o componente deriva a aba
 * ativa do `pathname` e navega via router (não usa `Tabs.Content`).
 *
 * Espelha o estilo do tab bar do detalhe da campanha do discador
 * (`Tabs variant="pill"` + `Tabs.List w-full` + ícone no trigger).
 *
 * @module modules/call-records/call-records-tabs
 */

"use client";

import { usePathname, useRouter } from "next/navigation";
import { PhoneIncoming, PhoneOutgoing, PhoneForwarded } from "lucide-react";
import { Tabs } from "@/components";

const TABS = [
  {
    value: "incoming",
    label: "Entrada",
    href: "/call-records/incoming",
    icon: PhoneIncoming,
  },
  {
    value: "outgoing",
    label: "Saída",
    href: "/call-records/outgoing",
    icon: PhoneOutgoing,
  },
  {
    value: "internal",
    label: "Interna",
    href: "/call-records/internal",
    icon: PhoneForwarded,
  },
] as const;

export function CallRecordsTabs() {
  const pathname = usePathname();
  const router = useRouter();

  const active =
    TABS.find(
      (t) => pathname === t.href || (pathname?.startsWith(t.href + "/") ?? false),
    )?.value ?? "incoming";

  return (
    <Tabs
      value={active}
      onValueChange={(v) => {
        const next = TABS.find((t) => t.value === v);
        if (next && next.value !== active) router.push(next.href);
      }}
      variant="pill"
      className="mb-6"
    >
      <Tabs.List className="w-full justify-start">
        {TABS.map((t) => (
          <Tabs.Trigger key={t.value} value={t.value}>
            <t.icon size={16} className="mr-2" /> {t.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  );
}
