// Lets plain `node` run the app's TypeScript: resolves "@/..." and imports without an extension.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const candidates = (file) => [file, `${file}.ts`, path.join(file, "index.ts")];

registerHooks({
  resolve(specifier, context, next) {
    let file;
    if (specifier.startsWith("@/")) file = path.join(root, specifier.slice(2));
    else if (/^\.\.?\//.test(specifier) && context.parentURL?.endsWith(".ts")) {
      file = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    const found = file && candidates(file).find((f) => f.endsWith(".ts") && existsSync(f));
    return next(found ? pathToFileURL(found).href : specifier, context);
  },
});
