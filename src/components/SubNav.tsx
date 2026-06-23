"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface SubNavItem {
  label: string;
  href: string;
}

interface SubNavProps {
  items: SubNavItem[];
}

export function SubNav({ items }: SubNavProps) {
  const pathname = usePathname();

  return (
    <nav className="border-b mb-6">
      <div className="flex gap-1 overflow-x-auto">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
              pathname === item.href || (pathname?.startsWith(item.href + "/") ?? false)
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export const PbxSubNav = () => (
  <SubNav
    items={[
      { label: "Dashboard", href: "/pbx" },
      { label: "Departamentos", href: "/pbx/departments" },
      { label: "Ramais", href: "/pbx/extensions" },
      { label: "Rel. Analítico", href: "/pbx/reports/analytic" },
      { label: "Rel. Sintético", href: "/pbx/reports/synthetic" },
    ]}
  />
);

export const CallCenterSubNav = () => (
  <SubNav
    items={[
      { label: "Dashboard", href: "/call-center" },
      { label: "Projetos", href: "/call-center/projects" },
      { label: "Pausas", href: "/call-center/pauses" },
      { label: "Operadores", href: "/call-center/agents" },
      { label: "Rel. Analítico", href: "/call-center/reports/analytic" },
      { label: "Rel. Sintético", href: "/call-center/reports/synthetic" },
      { label: "Rel. Operacional", href: "/call-center/reports/operational" },
      { label: "Rel. Pausas", href: "/call-center/reports/pauses" },
      { label: "Desbloqueios", href: "/call-center/reports/unlocks" },
    ]}
  />
);

export const QueuesSubNav = () => (
  <SubNav
    items={[
      { label: "Dashboard", href: "/queues" },
      { label: "Filas", href: "/queues/manage" },
      { label: "SLA", href: "/queues/sla" },
    ]}
  />
);

export const CallRecordsSubNav = () => (
  <SubNav
    items={[
      { label: "Dashboard", href: "/call-records" },
      { label: "Recebidas", href: "/call-records/incoming" },
      { label: "Realizadas", href: "/call-records/outgoing" },
      { label: "Internas", href: "/call-records/internal" },
    ]}
  />
);

export function MonitoringSubNav() {
  return (
    <SubNav
      items={[
        { label: "Dashboard", href: "/monitoring" },
        { label: "Agentes", href: "/monitoring/agents" },
        { label: "Filas", href: "/monitoring/queues" },
        { label: "Ramais", href: "/monitoring/extensions" },
      ]}
    />
  );
}
