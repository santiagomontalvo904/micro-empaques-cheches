import { guardPlant } from "@/server/access";
import { useSupabaseData } from "@/server/config";
import { failure, RequestError } from "@/server/http";
import { postgresPool } from "@/server/postgres";

export async function GET() {
  try {
    await guardPlant("settings.write");
    if (!useSupabaseData) throw new RequestError("Los datos de Supabase no están activos.", 404);

    const { rows: [source] } = await postgresPool().query<{ filename: string; workbook: Buffer }>(`
      select filename, workbook
      from micro_empaques.planning_workbooks
      order by imported_at desc, content_sha256
      limit 1
    `);
    if (!source) throw new RequestError("Aún no hay un libro de planeación archivado.", 404);

    const filename = encodeURIComponent(source.filename).replace(/['()*]/g, (char) =>
      "%" + char.charCodeAt(0).toString(16).toUpperCase(),
    );
    return new Response(new Uint8Array(source.workbook), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="planeacion.xlsx"; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return failure(error, 500, "No se pudo descargar el libro de planeación.");
  }
}
