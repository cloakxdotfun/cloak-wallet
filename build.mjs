// Builds the extension into dist/, or with --release into release/.
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const watch = process.argv.includes("--watch");
const release = process.argv.includes("--release");
if (watch && release) throw new Error("--watch is for development builds only.");
const dist = join(root, release ? "release" : "dist");

/** Private/local RPC only. Never injected into --release packages. */
function privateWalletRpc() {
  if (release) return "";
  const value = process.env.CLOAK_WALLET_RPC_URL?.trim() ?? "";
  if (!value) return "";
  if (!value.startsWith("https://")) throw new Error("CLOAK_WALLET_RPC_URL must be an https URL.");
  if (/[?&]api-key=/i.test(value)) {
    console.warn("CLOAK_WALLET_RPC_URL includes an api-key; keep this build private.");
  }
  return value;
}

const walletRpc = privateWalletRpc();

const common = {
  bundle: true,
  platform: "browser",
  target: ["chrome116"],
  format: "esm",
  minify: !watch,
  sourcemap: watch ? "inline" : false,
  jsx: "automatic",
  logLevel: "warning",
  legalComments: "none",
  loader: { ".woff2": "file", ".png": "file", ".svg": "file" },
  define: {
    "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production"),
    __RELEASE__: JSON.stringify(release),
    __WALLET_RPC_URL__: JSON.stringify(walletRpc),
  },
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const f of ["popup.html", "onboarding.html", "approve.html", "offscreen.html", "preview.html"]) {
  if (release && f === "preview.html") continue;
  cpSync(join(root, f), join(dist, f));
}
// SPR web prover workers must be loaded from extension URLs (esbuild does not emit nested workers).
const proverCandidates = [
  join(root, "node_modules/@heliuslabs/spr-web-prover/dist"),
  join(root, "../../node_modules/@heliuslabs/spr-web-prover/dist"),
];
const proverSrc = proverCandidates.find((path) => existsSync(path));
const proverDest = join(dist, "vendor/spr-web-prover");
if (proverSrc) {
  mkdirSync(proverDest, { recursive: true });
  cpSync(proverSrc, proverDest, { recursive: true });
} else {
  console.warn("warning: @heliuslabs/spr-web-prover dist not found; private proofs will not package");
}

const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
if (release) {
  delete manifest.key;
  manifest.host_permissions = (manifest.host_permissions ?? []).filter(
    (h) => !/localhost|127\.0\.0\.1|devnet/.test(h),
  );
  for (const cs of manifest.content_scripts ?? []) cs.matches = ["https://*/*"];
}
writeFileSync(join(dist, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
cpSync(join(root, "public"), dist, { recursive: true });
if (release && existsSync(proverDest)) {
  for (const file of readdirSync(proverDest, { recursive: true }).map(String)) {
    if (file.endsWith(".d.ts") || file.endsWith(".map") || file.startsWith("scripts/") || file.startsWith("scripts\\")) {
      rmSync(join(proverDest, file), { force: true });
    }
  }
  rmSync(join(proverDest, "scripts"), { recursive: true, force: true });
}

const iconPath = join(dist, "icons/128.png");
const iconData = existsSync(iconPath)
  ? `data:image/png;base64,${readFileSync(iconPath).toString("base64")}`
  : "data:image/png;base64,iVBORw0KGgo=";

const cssEntryPlugin = {
  name: "write-css-sidecars",
  setup(build) {
    // esbuild emits CSS next to JS when css is imported from TSX.
  },
};

const builds = [
  { ...common, entryPoints: { background: join(root, "src/background.ts") }, outdir: dist },
  {
    ...common,
    entryPoints: {
      popup: join(root, "src/ui/popup.tsx"),
      onboarding: join(root, "src/ui/onboarding.tsx"),
      approve: join(root, "src/ui/approve.tsx"),
      ...(release ? {} : { preview: join(root, "src/ui/preview.tsx") }),
      offscreen: join(root, "src/ui/offscreen.ts"),
    },
    outdir: dist,
    plugins: [cssEntryPlugin],
  },
  { ...common, format: "iife", entryPoints: { content: join(root, "src/provider/content.ts") }, outdir: dist },
  {
    ...common,
    format: "iife",
    entryPoints: { inject: join(root, "src/provider/inject.ts") },
    outdir: dist,
    define: { ...common.define, __CLOAK_ICON__: JSON.stringify(iconData) },
  },
];

if (watch) {
  for (const options of builds) await (await esbuild.context(options)).watch();
  console.log("watching for changes…");
} else {
  for (const options of builds) await esbuild.build(options);
  if (release) releaseChecks();
  console.log(`built ${dist}`);
}

function releaseChecks() {
  const files = readdirSync(dist, { recursive: true }).map(String).filter((f) => statSync(join(dist, f)).isFile());
  for (const f of files.filter((f) => f.endsWith(".js"))) {
    const code = readFileSync(join(dist, f), "utf8");
    // web3.js embeds clusterApiUrl maps (api.devnet.solana.com); ignore those.
    for (const bad of [
      "rings.run",
      "Rings Wallet",
      "rings-wallet",
      "localhost:3000",
      "localhost:3100",
      "Continue in Cloak",
      "open-cloak",
      "api-key=",
      "mainnet.helius-rpc.com/?api-key",
    ]) {
      if (code.includes(bad)) throw new Error(`release/${f} still holds "${bad}"`);
    }
  }
  const notices = [
    "Cloak Wallet third-party notices",
    "",
    "This build bundles open-source packages listed in package-lock.json.",
    "License texts for MIT, Apache-2.0, BSD-3-Clause, ISC, 0BSD, and OFL-1.1 are retained by their authors.",
  ].join("\n");
  writeFileSync(join(dist, "THIRD_PARTY_NOTICES.txt"), `${notices}\n`);
  writeFileSync(
    join(dist, "release.json"),
    `${JSON.stringify({ name: "cloak-wallet", version: manifest.version, builtAt: new Date().toISOString() }, null, 2)}\n`,
  );
}
