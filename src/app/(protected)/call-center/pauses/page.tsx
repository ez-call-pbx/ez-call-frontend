"use client";
export const dynamic = "force-dynamic";

import CallCenterPausas from "@/views/CallCenterPausas";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.CALLCENTER}>
      <CallCenterPausas />
    </RequirePermission>
  );
}
