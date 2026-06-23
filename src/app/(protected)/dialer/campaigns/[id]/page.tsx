import DiscadorCampanhaDetalhe from "@/views/DiscadorCampanhaDetalhe";
import { RequirePermission } from "@/components";
import { PERMISSIONS } from "@/lib/permissions";
import { demoCampaignParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoCampaignParams() : [];
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!id) return null;

  return (
    <RequirePermission perm={PERMISSIONS.DIALER}>
      <DiscadorCampanhaDetalhe campaignId={id} />
    </RequirePermission>
  );
}
