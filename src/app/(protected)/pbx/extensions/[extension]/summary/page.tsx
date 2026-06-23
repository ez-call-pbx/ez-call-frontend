import PbxRamaisResumo from "@/views/PbxRamaisResumo";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoExtensionParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoExtensionParams() : [];
}

export default async function Page({ params }: { params: Promise<{ extension: string }> }) {
  const { extension } = await params;

  if (!extension) return null;

  return (
    <RequirePermission perm={PERMISSIONS.PBX}>
      <PbxRamaisResumo extension={extension} />
    </RequirePermission>
  );
}
