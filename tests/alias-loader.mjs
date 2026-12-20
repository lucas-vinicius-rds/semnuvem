import fs from "node:fs";
import moduleApi from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = path.resolve(process.cwd());
const srcDir = path.join(rootDir, "src");
const rootPkgUrl = pathToFileURL(path.join(rootDir, "package.json")).href;

function resolveCandidate(basePath) {
  const candidates = [
    basePath,
    basePath + ".ts",
    basePath + ".tsx",
    basePath + ".mjs",
    basePath + ".js",
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

if (typeof moduleApi.registerHooks === "function") {
  moduleApi.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const rel = specifier.slice(2);
        const resolved = resolveCandidate(path.join(srcDir, rel));
        if (resolved) return { url: resolved, shortCircuit: true };
      }
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        context.parentURL?.startsWith("file://")
      ) {
        const parentPath = new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1");
        const target = path.resolve(path.dirname(parentPath), specifier);
        const resolved = resolveCandidate(target);
        if (resolved) return { url: resolved, shortCircuit: true };
      }
      try {
        return nextResolve(specifier, context);
      } catch (err) {
        if (!specifier.startsWith("node:") && !specifier.startsWith(".") && !specifier.startsWith("/")) {
          return nextResolve(specifier, { ...context, parentURL: rootPkgUrl });
        }
        throw err;
      }
    },
  });
} else {
  const hooksCode = `
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SRC_DIR = ${JSON.stringify(srcDir)};
const ROOT_PKG_URL = ${JSON.stringify(rootPkgUrl)};

function resolveCandidate(basePath) {
  const candidates = [
    basePath,
    basePath + ".ts",
    basePath + ".tsx",
    basePath + ".mjs",
    basePath + ".js",
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const resolved = resolveCandidate(path.join(SRC_DIR, rel));
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file://")) {
    const parentPath = new URL(context.parentURL).pathname.replace(/^\\/([A-Za-z]:)/, "$1");
    const target = path.resolve(path.dirname(parentPath), specifier);
    const resolved = resolveCandidate(target);
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!specifier.startsWith("node:") && !specifier.startsWith(".") && !specifier.startsWith("/")) {
      return nextResolve(specifier, { ...context, parentURL: ROOT_PKG_URL });
    }
    throw err;
  }
}
`;
  moduleApi.register(
    "data:text/javascript," + encodeURIComponent(hooksCode),
    pathToFileURL(rootDir + "/")
  );
}
