"use client";

import { MonitoringShell } from "@/components/MonitoringShell";

export default function MonitoringLayoutSegment({
  children,
}: {
  children: React.ReactNode;
}) {
  return <MonitoringShell>{children}</MonitoringShell>;
}
