"use client";
export const dynamic = "force-dynamic";

import Discador from "@/views/Discador";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.DIALER}>
      <Discador />
    </RequirePermission>
  );
}
