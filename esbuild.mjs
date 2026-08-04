import * as esbuild from "esbuild";
import copyStaticFiles from "esbuild-copy-static-files";
import { parseArgs } from "util";
import { hooks, rasterizeIcons } from "./buildUtils.js";
const ICON_SOURCE = "src/resources/icons/icon.svg";
const ICON_SIZES = [16, 32, 48, 128];

const { values } = parseArgs({
	options: {
		watch: {
			type: "boolean",
			default: false,
			short: "w",
			help: "Watch for changes"
		},
		dev: {
			type: "boolean",
			default: true,
			short: "d",
			help: "Development mode"
		},
		production: {
			type: "boolean",
			default: false,
			short: "p",
			help: "Production mode"
		},
		serve: {
			type: "boolean",
			default: false,
			short: "s",
			help: "Serve the extension directory"
		}
	}
});

const args = values;

const content = await esbuild.context({
	entryPoints: ["src/content/youtube-full-size.js"],
	format: "esm",
	bundle: true,
	outdir: "dist/content",
	minify: args.production,
	sourcemap: args.dev && !args.production,
	platform: "browser",
	target: ["chrome126"],
	loader: {
		".woff": "copy",
		".woff2": "copy",
		".ttf": "copy",
		".eot": "copy",
		".svg": "copy",
		".png": "copy",
		".jpg": "copy",
		".jpeg": "copy"
	},
	plugins: [
		hooks({
			start: () => console.time("Content build completed in"),
			end: () => console.timeEnd("Content build completed in")
		}),
		copyStaticFiles({
			src: "src/resources",
			dest: "dist/resources",
			dereference: true,
			preserveTimestamps: true,
			recursive: true
		}),
		copyStaticFiles({
			src: "src/manifest.json",
			dest: "dist/manifest.json",
			dereference: true,
			preserveTimestamps: true
		}),
		copyStaticFiles({
			src: "README.md",
			dest: "dist/README.md",
			dereference: true,
			preserveTimestamps: true
		}),
		copyStaticFiles({
			src: "LICENSE",
			dest: "dist/LICENSE",
			dereference: true,
			preserveTimestamps: true
		}),
		rasterizeIcons({
			source: ICON_SOURCE,
			sizes: ICON_SIZES,
			outputPattern: (size) => `dist/resources/icons/icon-${size}.png`
		})
	]
});

const styles = await esbuild.context({
	entryPoints: [
		"src/styles/youtube-full-size.css"
	],
	outdir: "dist/styles",
	minify: args.production,
	sourcemap: args.dev && !args.production,
	bundle: true,
	loader: {
		".woff": "copy",
		".woff2": "copy",
		".ttf": "copy",
		".eot": "copy",
		".svg": "copy",
		".png": "copy",
		".jpg": "copy",
		".jpeg": "copy"
	},
	plugins: [
		hooks({
			start: () => console.time("Styles build completed in"),
			end: () => console.timeEnd("Styles build completed in")
		})
	]
});

console.time("Build completed in");

if (args.watch) {
	await Promise.all([
		content.watch(),
		styles.watch()
	]);

	console.log("Watching for changes...");
} else {
	await Promise.all([
		content.rebuild(),
		styles.rebuild()
	]);
}

if (args.serve) {
	console.log("Starting server...");
	let { host, port } = await content.serve({
		servedir: "dist",
		host: "localhost",
		port: 8000
	});

	console.log(`Server running at http://${host}:${port}`);
}

if (!args.watch && !args.serve) {
	content.dispose();
	styles.dispose();
	console.log("");
	console.timeEnd("Build completed in");
	process.exit(0);
}
