// Gera out/.well-known/assetlinks.json e apple-app-site-association (etapa 15).
import { mkdir, writeFile } from "node:fs/promises";
import { appleAppSiteAssociation, assetLinks } from "./lib/app-links.mjs";

const dir = new URL("../out/.well-known/", import.meta.url);
const android = assetLinks(process.env.ANDROID_CERT_SHA256);
const apple = appleAppSiteAssociation(process.env.APPLE_TEAM_ID);
if (android || apple) await mkdir(dir, { recursive: true });
if (android) await writeFile(new URL("assetlinks.json", dir), JSON.stringify(android, null, 2));
if (apple) await writeFile(new URL("apple-app-site-association", dir), JSON.stringify(apple, null, 2));
console.log(`→ Links do app: Android ${android ? "gerado" : "sem ANDROID_CERT_SHA256"}; iOS ${apple ? "gerado" : "sem APPLE_TEAM_ID"}.`);
