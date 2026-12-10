import { backupDir, dataFile, usePostgres } from "@/server/config";
import { failure, json } from "@/server/http";
import { getSnapshot } from "@/server/plant-repository";
import { accountsEnabled, getAccessSession } from "@/server/access";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (accountsEnabled && !(await getAccessSession())?.permissions.includes("plant.read"))
      return json({ ok: true, application: "nextjs" });
    const { revision, lastBackupAt, lastBackupFile } = await getSnapshot();
    return json({
      ok: true,
      application: "nextjs",
      revision,
      storage: usePostgres ? "postgres" : "file",
      ...(!usePostgres && { dataFile, backupDir }),
      lastBackupAt,
      lastBackupFile,
    });
  } catch (error) {
    return failure(
      error,
      500,
      "El almacenamiento de planta no está disponible.",
    );
  }
}
