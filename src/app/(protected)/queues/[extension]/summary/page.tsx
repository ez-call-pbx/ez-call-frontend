import QueuesResumo from "@/views/QueuesResumo";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoQueueParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoQueueParams() : [];
}

export default async function Page({ params }: { params: Promise<{ extension: string }> }) {
  const { extension } = await params;

  if (!extension) return null;

  return (
    <RequirePermission perm={PERMISSIONS.QUEUES}>
      <QueuesResumo queueExtension={extension} />
    </RequirePermission>
  );
}
