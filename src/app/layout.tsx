import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PlantShell } from "@/components/plant-shell";
import { AccessProvider } from "@/features/access/access-context";
import { accountsEnabled } from "@/server/access";
import { useSupabaseData } from "@/server/config";
import "./globals.css";

export const metadata: Metadata = {
  title: "Micro Empaques Cheches · Planta",
  description: "Planeación y seguimiento de producción",
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body>
        <AccessProvider enabled={accountsEnabled}>
          <PlantShell supabaseData={useSupabaseData}>{children}</PlantShell>
        </AccessProvider>
      </body>
    </html>
  );
}
