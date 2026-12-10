import { ClientDetails } from "@/features/clients/client-detail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClientDetails key={id} id={id} />;
}
