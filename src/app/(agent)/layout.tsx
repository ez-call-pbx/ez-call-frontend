"use client";

import React from "react";
import NextDynamic from "next/dynamic";
import { AgentAuthProvider } from "@/contexts/agent-auth-context";

export const dynamic = "force-dynamic";

const AgentRequireAuth = NextDynamic(
  () => import("@/components/RequireAuth").then((m) => m.AgentRequireAuth),
  { ssr: false },
);

export default function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AgentAuthProvider>
      <AgentRequireAuth>{children}</AgentRequireAuth>
    </AgentAuthProvider>
  );
}
