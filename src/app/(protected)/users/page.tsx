"use client";
export const dynamic = "force-dynamic";

import UsersView from "@/views/Users";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <RequirePermission perm={PERMISSIONS.ADMIN}>
      <UsersView />
    </RequirePermission>
  );
}