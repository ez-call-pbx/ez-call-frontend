import { redirect } from "next/navigation";
import { demoCampaignParams } from "@/lib/presentation/static-params";

export function generateStaticParams() {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? demoCampaignParams() : [];
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dialer/campaigns/${id}?tab=leads`);
}
