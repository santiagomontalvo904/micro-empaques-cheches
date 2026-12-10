import { guardPlant } from "@/server/access";
import { catalogFailure, catalogId, guardSheetChange } from "@/server/client-catalog";
import { json } from "@/server/http";
import { changeSheet, readSheetUpload, signSheet } from "@/server/reference-sheets";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    await guardPlant("plant.read");
    const query = new URL(request.url).searchParams;
    const download = query.get("download") === "1";
    const sheet = await signSheet(catalogId((await params).id), download);
    return download || query.get("image") === "1" ? new Response(null, {
      status: 307,
      headers: { Location: sheet.url, "Cache-Control": "no-store" },
    }) : json(sheet);
  } catch (error) {
    return catalogFailure(error, "No se pudo abrir la ficha técnica.");
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    await guardSheetChange(request);
    const id = catalogId((await params).id);
    return json(await changeSheet(id, await readSheetUpload(request)));
  } catch (error) {
    return catalogFailure(error, "No se pudo guardar la ficha técnica.");
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    await guardSheetChange(request);
    return json(await changeSheet(catalogId((await params).id)));
  } catch (error) {
    return catalogFailure(error, "No se pudo eliminar la ficha técnica.");
  }
}
