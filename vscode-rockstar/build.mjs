// Bundles the extension. The grammar lives in ../codemirror-lang-rockstar, so
// @lezer/* imports from there must resolve to *this* package's copies: Lezer
// highlight tags are compared by identity, so two copies would never match.
import * as esbuild from "esbuild"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const singleLezer = {
	name: "single-lezer",
	setup(build) {
		build.onResolve({ filter: /^@lezer\// }, args => ({ path: require.resolve(args.path) }))
	}
}

const common = { bundle: true, platform: "node", format: "cjs", target: "node18", plugins: [singleLezer], logLevel: "info" }

await esbuild.build({ ...common, entryPoints: ["src/extension.ts"], outfile: "dist/extension.js", external: ["vscode"], minify: process.argv.includes("--minify") })
await esbuild.build({ ...common, entryPoints: ["src/semantic.ts"], outfile: "dist/semantic.cjs" })
