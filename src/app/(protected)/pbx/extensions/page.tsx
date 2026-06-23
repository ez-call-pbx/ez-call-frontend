"use client";
export const dynamic = "force-dynamic";

import PbxRamais from "@/views/PbxRamais";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.PBX}>
      <PbxRamais />
    </RequirePermission>
  );
}
