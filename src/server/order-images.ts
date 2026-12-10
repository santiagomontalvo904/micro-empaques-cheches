import { promises as fs } from "node:fs";
import path from "node:path";
import { backupDir, dataDir, usePostgres } from "./config";
import { replaceFile } from "./durable-file";
import { plantDatabase } from "./postgres";

export const imageExtensions = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
]);
const directories = [dataDir, backupDir].map((dir) =>
  path.join(dir, "order-images"),
);

export async function saveImage(
  id: string,
  extension: string,
  bytes: Uint8Array,
) {
  if (usePostgres) {
    const database = await plantDatabase();
    await database.query(
      `INSERT INTO micro_empaques.order_images (id, extension, bytes)
       VALUES ($1, $2, $3)
       ON CONFLICT (id, extension) DO UPDATE SET bytes = EXCLUDED.bytes`,
      [id, extension, Buffer.from(bytes)],
    );
    return;
  }
  for (const directory of directories) {
    await fs.mkdir(directory, { recursive: true });
    await replaceFile(path.join(directory, id + extension), bytes);
  }
}

export async function loadImage(id: string) {
  if (usePostgres) {
    const database = await plantDatabase();
    const { rows } = await database.query<{ extension: string; bytes: Buffer }>(
      "SELECT extension, bytes FROM micro_empaques.order_images WHERE id = $1",
      [id],
    );
    for (const [contentType, extension] of imageExtensions) {
      const image = rows.find((row) => row.extension === extension);
      if (image) return { contentType, bytes: image.bytes };
    }
  }
  for (const [contentType, extension] of imageExtensions) {
    for (const directory of directories) {
      try {
        return {
          contentType,
          bytes: await fs.readFile(path.join(directory, id + extension)),
        };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  }
  return null;
}
