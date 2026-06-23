"use client";
export const dynamic = "force-dynamic";

import CallCenterProjetos from "@/views/CallCenterProjetos";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.CALLCENTER}>
      <CallCenterProjetos />
    </RequirePermission>
  );
}
