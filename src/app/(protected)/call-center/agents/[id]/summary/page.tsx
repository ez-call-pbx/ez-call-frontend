import CallCenterOperadoresResumo from "@/views/CallCenterOperadoresResumo";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoAgentParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoAgentParams() : [];
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!id) return null;

  return (
    <RequirePermission perm={PERMISSIONS.CALLCENTER}>
      <CallCenterOperadoresResumo agentId={id} />
    </RequirePermission>
  );
}
