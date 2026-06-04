import { defineConfig } from "vitest/config";

// The @repo/* packages use NodeNext-style relative imports with explicit ".js"
// specifiers (e.g. `./schema.js`) that actually point at ".ts" sources. Vitest
// (Vite) resolves them literally and would fail, so map ".js" → ".ts" for
// relative imports before the default resolver runs.
const jsToTsResolver = {
  name: "js-to-ts-resolver",
  enforce: "pre" as const,
  async resolveId(this: any, source: string, importer: string | undefined, options: any) {
    if (importer && source.startsWith(".") && source.endsWith(".js")) {
      const resolved = await this.resolve(
        source.slice(0, -3) + ".ts",
        importer,
        { ...options, skipSelf: true },
      );
      if (resolved) return resolved;
    }
    return null;
  },
};

export default defineConfig({
  plugins: [jsToTsResolver],
  test: {
    environment: "node",
    include: [
      "apps/**/*.{test,spec}.ts",
      "packages/**/*.{test,spec}.ts",
    ],
  },
});
