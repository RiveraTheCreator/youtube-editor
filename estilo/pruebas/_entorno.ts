// Se importa primero: fija el .env y las bases de Google/YouTube antes de que los módulos lean sus constantes.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
const d = mkdtempSync(resolve(tmpdir(), "yt-env-"));
process.env.VA_ENV = resolve(d, ".env");
writeFileSync(process.env.VA_ENV, "GOOGLE_CLIENT_ID=cid\nGOOGLE_CLIENT_SECRET=sec\nYOUTUBE_REFRESH_TOKEN=refresco-secreto\n");
export const ENV_DIR = d;
