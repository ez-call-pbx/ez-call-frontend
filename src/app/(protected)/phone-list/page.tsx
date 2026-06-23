"use client";
export const dynamic = "force-dynamic";

import PhoneListView from "@/views/PhoneList";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.PHONE_LIST}>
      <PhoneListView />
    </RequirePermission>
  );
}
