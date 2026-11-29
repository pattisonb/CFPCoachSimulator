// Build the published site: the React app (`ui/`) with the game beside it, to `ui/dist/`.
//
//     node tools/build_site.ts              # the real rosters, as `npm run dev` shows them
//     node tools/build_site.ts --generic    # every real name swapped for a lookalike (tools/generic)
//     node tools/build_site.ts --out DIR    # ... to another folder than ui/dist/
//
// Vercel runs this (vercel.json) and always builds generic: there VERCEL=1 turns `--generic` on by itself, so nothing
// published carries a real school, bowl, player or coach name. Nothing in the repository is changed: the game and the
// app are copied to a scratch folder, the names are swapped there, and the build reads the copy.
//
// What lands in `ui/dist/`: the app (`npm run build` in ui/), `worker.js` (the game's host in the browser) and
// `sim-worker.js` (its helpers), `game.js` (the whole game, app/game.ts as one script: both workers load it),
// the data pack a career reads (`game-data.br`, brotli, for a server that says so, and the same pack as
// `game-data.gz` for one that does not: see write_pack), `boot/` (the team picker's answers worked out ahead, so the
// first screen shows before the game has loaded: `boot/teams.json` and one `boot/teams/<slug>.json` a team) and
// `version.json` (the commit).
//
// Nothing is made from the data: the pack is the repository's data files as they are (a generic build's with the names
// swapped). A career's first league is read from the roster file by the game as it runs (career/league.ts).
//
// A generic build also takes a roster file (roster-file.js: a file the player loads to give the game other names, in his
// browser only): `write_names` publishes, beside game.js and the app's script, the list of the spots where a name
// stands in each (`game.names.json`, `app.names.json`: places and marks, never a name) and has index.html start the
// app through `RosterFile.boot`. No roster file is ever part of a build: tools/make_roster_file.ts makes one, to a git-ignored file.
//
// The dev server (ui/vite.config.ts) uses the same pieces: `bundle_game` for game.js and `dev_pack` for the data pack,
// with the real rosters and nothing written to the repository.
//
// The rosters the game reads (ROSTERS: data/engine_teams.json, data/player_potential.json) are committed files: no
// build makes them. A generic build swaps the names in its staged copy of them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOST = path.join(ROOT, "tools", "game_host.ts");      // the game on Node: the generated data and the boot answers

export const GAME_DIRS = ["engine", "sim", "teamdata", "career", "app"];     // the game
// the data a career reads through a season, its offseason and the next season's first week
export const DATA_FILES = [
  "data/engine_teams.json", "data/player_potential.json", "data/recruiting_model.json", "data/history/polls.json",
  "data/schedules.json", "data/schedule_rules.json", "data/series.json", "data/rivalries.json", "data/bowls.json",
  "data/fcs_map.json", "data/game_scale.json", "data/observed_tendencies.json",
  "data/poll_params.json", "data/program_history.json", "data/program_market.json",
  "data/program_profile.json", "data/coach_birth_years.json", "data/draft_targets.json",
  "data/major_cities.json", "data/base_meta.json", "data/old_saves.json",
];
// What a build makes itself from other data: nothing. The rosters and the teams' identities are committed files, and
// a career's first league is read from the roster file by the game as it runs (career/league.ts from_base).
export const GENERATED = [];
// The rosters as the game reads them, and the one place a real player's ratings live (the player's rule: a static file
// in the repository that he changes by hand, with nothing between a rating and the game). They are committed and
// nothing makes them: not the game, not the dev server, not a build. The hand ratings and the real-usage depth charts
// that once went into making them are part of them now. A generic build swaps the names in its copy.
export const ROSTERS = ["data/engine_teams.json", "data/player_potential.json"];
export const GAME_SCRIPT = "game.js";      // what ui/public/worker.js and sim-worker.js load
export const PACK = "game-data.br";        // what ui/public/worker.js downloads: the data pack, brotli (vercel.json says so to the browser)
export const PACK_GZIP = "game-data.gz";   // ... and the same pack as gzip, for a server that does not
// *tune* how hard brotli packs the data, 0 to 11: 11 is the smallest download (4.1 MB; 5 gives 5.7) and a minute and
// a half of the build. CFP_PACK_QUALITY sets it for one build (a quick one to look at: 5 packs in a second).
const PACK_QUALITY = Number(process.env.CFP_PACK_QUALITY || 11);
const PACK_WINDOW = 24;       // *tune* brotli's window, as a power of two (24: 16 MB, the most a browser reads)
const UI_SKIP = new Set(["node_modules", "dist"]);      // never copied with the app's source
export const GAME_NAMES = "game.names.json";      // where a roster file's names go in game.js (ui/public/worker.js reads it)
export const APP_NAMES = "app.names.json";        // ... and in the app's script (roster-file.js `boot`)
const APP_SCRIPT = /<script type="module" crossorigin src="(\.\/assets\/[^"]+\.js)"><\/script>/;      // the app's script in the built index.html

function commit() {
  const r = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8", timeout: 30000 });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : "dev";
}

function run(cmd, args, cwd, env = {}) {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, ...env }, shell: cmd.endsWith(".cmd") });      // (Windows starts a .cmd through its shell)
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status})`);
}

const copy_tree = (from, to, skip = new Set()) => fs.cpSync(from, to, { recursive: true, filter: (src) => !skip.has(path.basename(src)) });

/**
 * Copy the game (and the app's source) to `work` and swap the names there when `generic`. The rosters and the teams'
 * identities are the committed ones in every build (a generic build swaps the names in its copy of them with
 * everything else: tools/generic/scrub.ts), and nothing is made from them. Returns the staged project root.
 */
export async function stage(work, generic) {
  const root = path.join(work, "project");
  for (const d of GAME_DIRS) copy_tree(path.join(ROOT, d), path.join(root, d));
  // the preset faces go with the rosters (the player's ask): a face file holds face parts only, keyed by player id
  // and coach name, and a generic build's scrub renames those keys and the file with everything else
  copy_tree(path.join(ROOT, "cfb_sim_data"), path.join(root, "cfb_sim_data"));
  fs.mkdirSync(path.join(root, "data", "history"), { recursive: true });
  for (const name of fs.readdirSync(path.join(ROOT, "data")).sort()) {
    if (name.endsWith(".json")) fs.copyFileSync(path.join(ROOT, "data", name), path.join(root, "data", name));
  }
  fs.copyFileSync(path.join(ROOT, "data", "history", "polls.json"), path.join(root, "data", "history", "polls.json"));
  copy_tree(path.join(ROOT, "ui"), path.join(root, "ui"), UI_SKIP);
  copy_tree(path.join(ROOT, "pocket-faces"), path.join(root, "pocket-faces"), UI_SKIP);      // the app reads it as source
  if (generic) {
    const scrub = path.join(ROOT, "tools", "generic", "scrub.ts");
    if (!fs.existsSync(scrub)) throw new Error("tools/generic/scrub.ts is missing: a generic build cannot swap the names without it");
    await (await import(pathToFileURL(scrub).href)).run(root);
  }
  return root;
}

/** Every path the data pack holds, relative to the project root; `read(path)` gives a file's text. */
export function game_files(read, list) {
  return [
    ...DATA_FILES,
    ...list("cfb_sim_data/faces").filter((n) => n.endsWith(".json")).sort().map((n) => `cfb_sim_data/faces/${n}`),
  ];
}

/**
 * The game's data as one file, not yet packed: "CFPK", its whole length and its index's length (two 32-bit numbers,
 * low byte first), the index as JSON ([[path, bytes], ...]), then every file's text one after another
 * (ui/public/worker.js `unpack` reads it).
 */
export function pack_bytes(files, read) {
  const bodies = files.map((f) => Buffer.from(read(f), "utf8"));
  const index = Buffer.from(JSON.stringify(files.map((f, i) => [f, bodies[i].length])), "utf8");
  const head = Buffer.alloc(12);
  head.write("CFPK", 0, "latin1");
  head.writeUInt32LE(12 + index.length + bodies.reduce((n, b) => n + b.length, 0), 4);
  head.writeUInt32LE(index.length, 8);
  return Buffer.concat([head, index, ...bodies]);
}

/**
 * The data pack, to `out`: brotli (4.2 MB), which the browser itself unpacks when the server sends it with `Content-Encoding: br` (vercel.json), and the
 * same pack as gzip (7.1 MB), which the worker falls back on and unpacks where a server does not.
 */
export function write_pack(root, out) {
  const read = (f) => {
    if (!fs.existsSync(path.join(root, f))) throw new Error(`missing data file for the pack: ${f}`);
    return fs.readFileSync(path.join(root, f), "utf8");
  };
  const files = game_files(read, (dir) => fs.readdirSync(path.join(root, dir)));
  const raw = pack_bytes(files, read);
  const br = zlib.brotliCompressSync(raw, { params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: PACK_QUALITY, [zlib.constants.BROTLI_PARAM_LGWIN]: PACK_WINDOW,
    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  fs.writeFileSync(path.join(out, PACK), br);
  const gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(path.join(out, PACK_GZIP), gz);
  return { files, raw_bytes: raw.length, pack_bytes: br.length, gzip_bytes: gz.length };
}

/**
 * The whole game as one plain script that sets the global `Game` (ui/game.entry.ts), for worker.js and sim-worker.js.
 * `ui`: the app's folder (its node_modules has esbuild and the gzip library). Minified, it has no comments: they are
 * the only place the code names a school.
 */
export function bundle_game(ui, outfile, minify = true) {
  const esbuild = createRequire(path.join(ui, "package.json"))("esbuild");
  esbuild.buildSync({ entryPoints: [path.join(ui, "game.entry.ts")], bundle: true, format: "iife", globalName: "Game", minify,
    logLevel: "warning", outfile, absWorkingDir: ui });
}

/**
 * The browser's own scripts (ui/workers/*.ts): the game's worker, its helpers and the roster file reader, each a plain script
 * the browser loads by name (worker.js, sim-worker.js, roster-file.js). Their types are taken off and nothing else changes:
 * each stays a script, not a module, with the globals it sets (`RosterFile`) and the importScripts it makes.
 */
export const BROWSER_SCRIPTS = ["worker", "sim-worker", "roster-file"];

export function browser_script(ui, name) {
  const esbuild = createRequire(path.join(ui, "package.json"))("esbuild");
  const file = path.join(ui, "workers", `${name}.ts`);
  return esbuild.transformSync(fs.readFileSync(file, "utf8"), { loader: "ts", sourcefile: file, target: "es2022" }).code;
}

export function write_browser_scripts(ui, out) {
  for (const name of BROWSER_SCRIPTS) fs.writeFileSync(path.join(out, `${name}.js`), browser_script(ui, name));
}

/** The team picker's answers, asked of the staged game once and written as plain files. Returns how many teams. */
export function write_boot(root, dest) {
  run(process.execPath, [HOST, root, "boot", dest], root);
  return fs.readdirSync(path.join(dest, "teams")).filter((n) => n.endsWith(".json")).length;
}

/**
 * What lets a generic build take a roster file: the lists of where a name stands in `out`'s game.js and app script, and
 * index.html starting the app through RosterFile.boot. The same two scripts are built again from the source names (in
 * `tmp`, never published) and compared piece by piece with the published ones (tools/roster_file.ts). Returns what was
 * listed; a build this fails on is published as it was, and takes no roster file.
 */
export async function write_names(tmp, out, env) {
  try {
    const roster_file = await import("./roster_file.ts");
    const { Maps } = await import("./generic/scrub.ts");
    const root = path.join(tmp, "names");
    for (const d of GAME_DIRS) copy_tree(path.join(ROOT, d), path.join(root, d));
    copy_tree(path.join(ROOT, "ui"), path.join(root, "ui"), UI_SKIP);
    copy_tree(path.join(ROOT, "pocket-faces"), path.join(root, "pocket-faces"), UI_SKIP);
    const ui = path.join(root, "ui");
    fs.symlinkSync(path.join(ROOT, "ui", "node_modules"), path.join(ui, "node_modules"), "junction");
    run(process.execPath, [path.join(ui, "node_modules", "vite", "bin", "vite.js"), "build", "--logLevel", "warn"], ui, env);
    bundle_game(ui, path.join(root, GAME_SCRIPT));
    const page = fs.readFileSync(path.join(out, "index.html"), "utf8");
    const entry = APP_SCRIPT.exec(page), real_entry = APP_SCRIPT.exec(fs.readFileSync(path.join(ui, "dist", "index.html"), "utf8"));
    if (!entry || !real_entry) throw new Error("index.html does not load the app the way this expects");
    const pairs = roster_file.pairs_of(new Maps(ROOT));
    const report: Record<string, any> = {};
    const lists = [
      [GAME_NAMES, path.join(out, GAME_SCRIPT), path.join(root, GAME_SCRIPT)],
      [APP_NAMES, path.join(out, entry[1]), path.join(ui, "dist", real_entry[1])],
    ].map(([name, made, real]): [string, any] => {
      const a = fs.readFileSync(made, "utf8"), b = fs.readFileSync(real, "utf8");
      const { names, problems } = roster_file.names_map(ui, a, b, pairs);
      const proof = roster_file.check_map(ui, a, b, names, pairs);
      problems.push(...proof.wrong);
      if (proof.renamed) problems.push(`${proof.renamed} variables are not the same ones`);
      names.complete = !problems.length;
      for (const p of problems.slice(0, 12)) console.warn(`roster files: ${name}: ${p}`);
      report[name] = { spots: names.spots.length, complete: names.complete };
      return [name, names];
    });
    for (const [name, names] of lists) fs.writeFileSync(path.join(out, name), JSON.stringify(names));
    fs.writeFileSync(path.join(out, "index.html"), page.replace(APP_SCRIPT,
      () => `<script src="./roster-file.js"></script>\n    <script>RosterFile.boot(${JSON.stringify(entry[1])}, ${JSON.stringify(`./${APP_NAMES}`)});</script>`));
    return report;
  } catch (err) {
    console.warn("roster files: the lists of names could not be made, so this build takes no roster file:", err);
    for (const name of [GAME_NAMES, APP_NAMES]) fs.rmSync(path.join(out, name), { force: true });
    return null;
  }
}

/** Write the site to `out` (wiped first). */
export async function build({ out = path.join(ROOT, "ui", "dist"), generic = false } = {}) {
  const version = commit();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cfp-site-"));
  try {
    const modules = path.join(ROOT, "ui", "node_modules");
    if (!fs.existsSync(modules)) throw new Error("ui/node_modules is missing: run `npm ci` in ui/ first");
    const root = await stage(tmp, generic);
    const ui = path.join(root, "ui");
    fs.symlinkSync(modules, path.join(ui, "node_modules"), "junction");
    const env = { VITE_GAME_VERSION: version, ...(generic ? { VITE_ROSTER_FILES: "1" } : {}) };      // (a roster file is for the lookalike names only)
    run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], ui, env);
    fs.rmSync(out, { recursive: true, force: true });
    copy_tree(path.join(ui, "dist"), out);
    bundle_game(ui, path.join(out, GAME_SCRIPT));
    write_browser_scripts(ui, out);
    const roster_files = generic ? await write_names(tmp, out, env) : null;
    const pack = write_pack(root, out);
    const teams = write_boot(root, path.join(out, "boot"));
    fs.writeFileSync(path.join(out, "version.json"), JSON.stringify({ commit: version, generic }));
    return { ...pack, teams, roster_files, game_bytes: fs.statSync(path.join(out, GAME_SCRIPT)).size };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- the dev server's data ----------------------------------------------------------------------------------------

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.isDirectory()) { if (e.name !== "test" && e.name !== "node_modules") yield* walk(path.join(dir, e.name)); }
    else yield path.join(dir, e.name);
  }
}

/** What the dev server's data pack holds, as one word: it changes when a data file does. */
function sources_key() {
  const h = crypto.createHash("sha1");
  const add = (f) => { const s = fs.statSync(f); h.update(`${path.relative(ROOT, f)}:${s.size}:${Math.round(s.mtimeMs)}\n`); };
  for (const f of walk(path.join(ROOT, "cfb_sim_data"))) add(f);
  for (const name of fs.readdirSync(path.join(ROOT, "data")).sort()) if (name.endsWith(".json")) add(path.join(ROOT, "data", name));
  add(path.join(ROOT, "data", "history", "polls.json"));
  add(fileURLToPath(import.meta.url));
  return h.digest("hex");
}

/**
 * The data pack for `npm run dev`, with the real rosters: the path of the pack (not compressed: it never leaves this
 * computer). It is the repository's data files as they are, put in one file under `cache` (never into the
 * repository) and put together again only when one of them has changed. Nothing is made from them.
 */
export function dev_pack(cache) {
  const key = sources_key();
  const file = path.join(cache, "game-data.pack"), key_file = path.join(cache, "key.txt");
  if (fs.existsSync(file) && fs.existsSync(key_file) && fs.readFileSync(key_file, "utf8") === key) return file;
  fs.mkdirSync(cache, { recursive: true });
  const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
  fs.writeFileSync(file, pack_bytes(game_files(read, (dir) => fs.readdirSync(path.join(ROOT, dir))), read));
  fs.writeFileSync(key_file, key);
  return file;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const generic = process.argv.includes("--generic") || !!process.env.VERCEL || !!process.env.GENERIC_NAMES;
  const mb = (n) => (n / 1e6).toFixed(1);
  const at = process.argv.indexOf("--out");
  const out = at === -1 ? path.join(ROOT, "ui", "dist") : path.resolve(process.argv[at + 1]);
  build({ out, generic }).then((info) => {
    console.log(`${path.relative(ROOT, out) || out}/: ${PACK} ${mb(info.pack_bytes)} MB (${PACK_GZIP} ${mb(info.gzip_bytes)} MB, ${mb(info.raw_bytes)} MB unpacked), `
      + `${info.files.length} files, ${GAME_SCRIPT} ${mb(info.game_bytes)} MB, ${info.teams} teams, ${generic ? "generic" : "real"} names`
      + (generic ? `, ${info.roster_files ? `takes a roster file (${Object.values(info.roster_files).map((v) => `${v.spots}${v.complete ? "" : " incomplete"}`).join(" and ")} names)` : "takes no roster file"}` : ""));
  }).catch((err) => { console.error(err); process.exit(1); });
}
