import "server-only";
import { createClient, type WebSocketLikeConstructor } from "@supabase/supabase-js";
import WebSocket from "ws";
import type { PoolClient } from "pg";
import { sheetExtension, sheetLimit, type Sheet } from "@/features/clients/types";
import { readBody, RequestError } from "./http";
import { postgresPool } from "./postgres";

const bucketName = "fichas-tecnicas";
const expiration = 600;
const extensions = ["jpg", "jpeg", "png", "webp"];

function storage() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new RequestError("Faltan las credenciales de Storage en el servidor.", 503);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { transport: WebSocket as unknown as WebSocketLikeConstructor },
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
    },
  }).storage.from(bucketName);
}

type Reference = {
  id: string;
  clientId: string;
  name: string;
  clientName: string;
  path: string | null;
  updatedAt: string | null;
};
type Bucket = ReturnType<typeof storage>;
type Image = { bytes: Uint8Array; type: string; extension: string };

const possiblePaths = (ref: Pick<Reference, "id" | "clientId">) =>
  extensions.map(extension => `${ref.clientId}/${ref.id}.${extension}`);

async function readReference(id: string, db: Pick<PoolClient, "query"> = postgresPool()) {
  const { rows } = await db.query<Reference>(`
    select r.id::text, r.cliente_id::text as "clientId", r.nombre as name, c.nombre as "clientName",
      r.ficha_tecnica_path as path, r.ficha_tecnica_actualizada_at as "updatedAt"
    from public.referencias r join public.clientes c on c.id = r.cliente_id where r.id = $1
  `, [id]);
  const ref = rows[0];
  if (!ref) throw new RequestError("La referencia no existe.", 404);
  if (ref.path && !possiblePaths(ref).includes(ref.path))
    throw new RequestError("La ficha tiene una ruta incompatible con esta referencia.", 409);
  return ref;
}

export async function signThumbnails(refs: Pick<Reference, "id" | "clientId" | "path">[]) {
  const paths = refs.flatMap(ref => ref.path && possiblePaths(ref).includes(ref.path) ? [ref.path] : []);
  if (!paths.length) return new Map<string, string>();
  try {
    const { data, error } = await storage().createSignedUrls(paths, expiration);
    if (error) throw error;
    return new Map(data.flatMap(item => item.path && item.signedUrl ? [[item.path, item.signedUrl]] : []));
  } catch {
    return new Map<string, string>();
  }
}

export async function signSheet(id: string, download = false): Promise<Sheet> {
  const ref = await readReference(id);
  if (!ref.path) throw new RequestError("Esta referencia todavía no tiene ficha técnica.", 404);
  const { data, error } = await storage().createSignedUrl(ref.path, expiration, { download });
  if (error || !data) throw new RequestError("Storage no pudo abrir la ficha técnica.", 502);
  return { url: data.signedUrl, referenceId: id, name: ref.name, clientName: ref.clientName, updatedAt: ref.updatedAt };
}

function validSignature(bytes: Buffer, extension: string) {
  if (extension === "jpg") return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (extension === "png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
}

export async function readSheetUpload(request: Request): Promise<Image> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data;/i.test(type))
    throw new RequestError("Envía la imagen en el campo archivo.", 415);
  const data = await readBody(request, sheetLimit + 16 * 1024);
  let fields: FormData;
  try {
    fields = await new Response(new Uint8Array(data), { headers: { "content-type": type } }).formData();
  } catch {
    throw new RequestError("El formulario de archivo no es válido.", 400);
  }
  const files = fields.getAll("archivo");
  const file = files[0];
  if (files.length !== 1 || typeof file === "string" || !file?.size)
    throw new RequestError("Selecciona una imagen para la ficha técnica.", 400);
  if (file.size > sheetLimit) throw new RequestError("La ficha debe pesar máximo 5 MB.", 413);
  const extension = sheetExtension(file.type);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!extension || !validSignature(bytes, extension))
    throw new RequestError("Usa una imagen JPG, PNG o WebP válida.", 415);
  return { bytes, type: file.type, extension };
}

async function upload(bucket: Bucket, path: string, bytes: Blob | Uint8Array, contentType: string) {
  const { error } = await bucket.upload(path, bytes, { upsert: true, contentType, cacheControl: "0" });
  if (error) throw new RequestError("Storage no pudo guardar la ficha técnica.", 502);
}

async function remove(bucket: Bucket, paths: string[]) {
  if (!paths.length) return;
  const { error } = await bucket.remove(paths);
  if (error) throw new RequestError("Storage no pudo eliminar la ficha anterior.", 502);
}

export async function changeSheet(id: string, image?: Image) {
  const bucket = storage();
  const db = await postgresPool().connect();
  const key = `cheches:ficha:${id}`;
  let locked = false;
  let discard: Error | undefined;
  try {
    try {
      const { rows } = await db.query<{ locked: boolean }>(
        "select pg_try_advisory_lock(hashtextextended($1, 0)) as locked", [key],
      );
      locked = rows[0].locked;
    } catch (error) {
      discard = new Error("No se pudo comprobar el bloqueo de Storage.");
      throw error;
    }
    if (!locked)
      throw new RequestError("Ya se está actualizando la ficha. Vuelve a intentarlo.", 409);
    const ref = await readReference(id, db);
    const path = image ? `${ref.clientId}/${id}.${image.extension}` : null;
    const previous = ref.path ? await bucket.download(ref.path) : undefined;
    if (previous?.error && !("status" in previous.error &&
      (previous.error.status === 404 || ("statusCode" in previous.error && previous.error.statusCode === "404"))))
      throw new RequestError("Storage no pudo leer la ficha anterior.", 502);

    try {
      if (image && path) await upload(bucket, path, image.bytes, image.type);
      await remove(bucket, possiblePaths(ref).filter(candidate => candidate !== path));
      const updated = await db.query<{ updatedAt: string | null }>(`
        update public.referencias
        set ficha_tecnica_path = $2, ficha_tecnica_actualizada_at = case when $2::text is null then null else now() end
        where id = $1 and ficha_tecnica_path is not distinct from $3
        returning ficha_tecnica_actualizada_at as "updatedAt"
      `, [id, path, ref.path]);
      if (!updated.rows[0])
        throw new RequestError("La ficha cambió durante la operación. Actualiza la referencia.", 409);
      return { hasSheet: path !== null, updatedAt: updated.rows[0].updatedAt };
    } catch (error) {
      try {
        if (previous?.data && ref.path) await upload(bucket, ref.path, previous.data, previous.data.type);
        if (path && path !== ref.path) await remove(bucket, [path]);
      } catch {
        console.error("No se pudo restaurar una ficha técnica tras un fallo.", id);
      }
      throw error;
    }
  } finally {
    if (locked) {
      try {
        await db.query("select pg_advisory_unlock(hashtextextended($1, 0))", [key]);
      } catch {
        discard = new Error("No se pudo liberar el bloqueo de Storage.");
      }
    }
    db.release(discard);
  }
}
