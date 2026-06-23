import CallCenterProjetosResumo from "@/views/CallCenterProjetosResumo";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoProjectParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoProjectParams() : [];
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!id) return null;

  return (
    <RequirePermission perm={PERMISSIONS.CALLCENTER}>
      <CallCenterProjetosResumo projectId={id} />
    </RequirePermission>
  );
}
