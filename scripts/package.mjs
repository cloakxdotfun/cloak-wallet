import { execFileSync } from "node:child_process";
import { cpSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "release", "manifest.json"), "utf8"));
cpSync(join(root, "PRIVACY.md"), join(root, "release", "PRIVACY.md"));
const zipName = `cloak-wallet-${manifest.version}.zip`;
execFileSync("rm", ["-f", join(root, zipName)]);
execFileSync("zip", ["-qr", join(root, zipName), "."], { cwd: join(root, "release") });
console.log(`packaged ${zipName}`);
