"use client";
export const dynamic = "force-dynamic";

import CallCenterOperadores from "@/views/CallCenterOperadores";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.CALLCENTER}>
      <CallCenterOperadores />
    </RequirePermission>
  );
}
