import { SupabaseData } from "@/features/production/supabase-data-view";

export default async function Page({ searchParams }: {
  searchParams: Promise<{ oc?: string; orderId?: string }>;
}) {
  const { oc, orderId } = await searchParams;
  const order = typeof oc === "string" ? oc : "";
  const id = typeof orderId === "string" ? orderId : "";
  return <SupabaseData key={id || order} initialOrder={order} initialOrderId={id} />;
}
