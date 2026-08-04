import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT_DIR = resolve(import.meta.dirname, "..");

/**
 * Runs repository validation.
 *
 * @returns {Promise<void>} A promise that resolves after validation.
 */
async function main() {
  await validateManifest();
  await validateContentScript();
  console.log("Validation passed");
}

/**
 * Validates the Chrome extension manifest.
 *
 * @returns {Promise<void>} A promise that resolves when the manifest is valid.
 */
async function validateManifest() {
  const manifest = JSON.parse(await readText("src/manifest.json"));

  assert(manifest.manifest_version === 3, "manifest_version must be 3");
  assert(manifest.name === "YT Full Size", "manifest name changed unexpectedly");
  assert(manifest.license == null, "Chrome manifests do not support a license field");
  assert(Array.isArray(manifest.content_scripts), "content_scripts must be declared");
  assert(manifest.content_scripts.length === 1, "expected one content script declaration");
}

/**
 * Validates content-script conventions.
 *
 * @returns {Promise<void>} A promise that resolves when the content script is valid.
 */
async function validateContentScript() {
  const source = await readText("src/content/youtube-full-size.js");

  assert(source.includes("class YouTubeFullSizeController"), "controller class is missing");
  assert(source.includes("/**"), "JSDoc comments are missing");
  assert(source.includes("ytfs-watch-page"), "watch page class is missing");
}

/**
 * Reads a repository-relative text file.
 *
 * @param {string} relativePath The path to read.
 * @returns {Promise<string>} The file contents.
 */
async function readText(relativePath) {
  return readFile(join(ROOT_DIR, relativePath), "utf8");
}

/**
 * Throws when a condition is false.
 *
 * @param {boolean} condition The condition to verify.
 * @param {string} message The error message.
 * @returns {void}
 */
function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

await main();
