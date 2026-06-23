"use client";
export const dynamic = "force-dynamic";

import PbxDepartamentos from "@/views/PbxDepartamentos";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.PBX}>
      <PbxDepartamentos />
    </RequirePermission>
  );
}
