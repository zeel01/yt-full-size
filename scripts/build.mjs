import { cp, mkdir, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { finished } from "node:stream/promises";
import { spawn } from "node:child_process";

const ROOT_DIR = resolve(import.meta.dirname, "..");
const DIST_DIR = join(ROOT_DIR, "dist");
const ZIP_PATH = join(ROOT_DIR, "yt-full-size.zip");
const COPY_PATHS = [
  "manifest.json",
  "LICENSE",
  "README.md",
  "src",
  "icons"
];

/**
 * Runs the build script.
 *
 * @returns {Promise<void>} A promise that resolves when the command completes.
 */
async function main() {
  const args = new Set(process.argv.slice(2));

  if (args.has("--clean")) {
    await clean();
    return;
  }

  await build();

  if (args.has("--zip")) {
    await zip();
  }

  if (args.has("--watch")) {
    console.log("Build complete. Re-run npm run build after edits; watch mode is intentionally minimal.");
  }
}

/**
 * Removes generated build artifacts.
 *
 * @returns {Promise<void>} A promise that resolves after cleanup.
 */
async function clean() {
  await rm(DIST_DIR, { recursive: true, force: true });
  await rm(ZIP_PATH, { force: true });
}

/**
 * Copies extension files into the dist directory.
 *
 * @returns {Promise<void>} A promise that resolves after files are copied.
 */
async function build() {
  await clean();
  await mkdir(DIST_DIR, { recursive: true });

  for (const relativePath of COPY_PATHS) {
    await copyPath(relativePath);
  }

  console.log(`Built ${DIST_DIR}`);
}

/**
 * Copies a source file or directory to dist.
 *
 * @param {string} relativePath The repository-relative path to copy.
 * @returns {Promise<void>} A promise that resolves when the path is copied.
 */
async function copyPath(relativePath) {
  const sourcePath = join(ROOT_DIR, relativePath);
  const targetPath = join(DIST_DIR, relativePath);
  const sourceStat = await stat(sourcePath);

  if (sourceStat.isDirectory()) {
    await cp(sourcePath, targetPath, { recursive: true });
    return;
  }

  await mkdir(dirname(targetPath), { recursive: true });
  await cp(sourcePath, targetPath);
}

/**
 * Creates a zip archive for Chrome extension distribution.
 *
 * @returns {Promise<void>} A promise that resolves after the archive is created.
 */
async function zip() {
  await rm(ZIP_PATH, { force: true });
  await runPowerShellArchive();
  console.log(`Bundled ${ZIP_PATH}`);
}

/**
 * Runs PowerShell Compress-Archive from inside dist.
 *
 * @returns {Promise<void>} A promise that resolves when compression completes.
 */
async function runPowerShellArchive() {
  const command = [
    "Compress-Archive",
    "-Path",
    "'*'",
    "-DestinationPath",
    quotePowerShellPath(ZIP_PATH)
  ].join(" ");

  await runCommand("powershell", ["-NoProfile", "-Command", command], DIST_DIR);
}

/**
 * Quotes a path for PowerShell.
 *
 * @param {string} pathValue The path to quote.
 * @returns {string} The quoted PowerShell string literal.
 */
function quotePowerShellPath(pathValue) {
  return `'${pathValue.replaceAll("'", "''")}'`;
}

/**
 * Runs a child process and rejects on non-zero exit.
 *
 * @param {string} command The executable to run.
 * @param {string[]} args The process arguments.
 * @param {string} cwd The working directory.
 * @returns {Promise<void>} A promise that resolves when the process exits successfully.
 */
async function runCommand(command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });

  await Promise.all([
    pipeOutput(child.stdout, process.stdout),
    pipeOutput(child.stderr, process.stderr)
  ]);

  const exitCode = await new Promise((resolveExit) => {
    child.on("close", resolveExit);
  });

  if (exitCode !== 0) {
    throw new Error(`${command} exited with code ${exitCode}`);
  }
}

/**
 * Pipes a readable stream to a writable stream.
 *
 * @param {Readable} readable The readable stream.
 * @param {NodeJS.WritableStream} writable The writable stream.
 * @returns {Promise<void>} A promise that resolves when piping finishes.
 */
async function pipeOutput(readable, writable) {
  readable.pipe(writable, { end: false });
  await finished(readable);
}

await main();
