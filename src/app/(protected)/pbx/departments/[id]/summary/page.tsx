import PbxDepartamentosResumo from "@/views/PbxDepartamentosResumo";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoDepartmentParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoDepartmentParams() : [];
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!id) return null;

  return (
    <RequirePermission perm={PERMISSIONS.PBX}>
      <PbxDepartamentosResumo departmentId={id} />
    </RequirePermission>
  );
}
