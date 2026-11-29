// Make the roster file that gives the published game the repository's own names and rosters.
//
//     node tools/make_roster_file.ts                    # to roster-files/real-names.roster.json and .json.gz
//     node tools/make_roster_file.ts --out FILE         # ... to FILE and FILE.gz
//     node tools/make_roster_file.ts --name "Real Names 2026" --id real-names-2026
//
// The published site carries lookalike names (tools/generic). A roster file is one file a player loads on the site's first
// screen (Load a Roster File) to see other names and rosters in his own browser: roster-file.js says how. This one holds
// what the swap took out: the source rosters, coaches, faces and data files, and for every lookalike the name it
// stands for. Either file loads: the .gz is the same roster file, smaller.
//
// A ROSTER FILE IS NEVER PUBLISHED AND NEVER COMMITTED. It holds the names the published site must not carry: it goes to a
// git-ignored place (roster-files/, *.roster.json*) and from there straight to the player. tests/test_roster_file.ts holds the
// build to that.
//
// How: the game is staged twice in a scratch folder, as tools/build_site.ts stages it for a build, with the swap and
// without; the roster file is what differs (tools/roster_file.ts `make`). The repository is not changed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import * as build from "./build_site.ts";
import { Maps } from "./generic/scrub.ts";
import { make } from "./roster_file.ts";

/** The roster file of the repository as it stands: {roster_file, json: its text}. */
export async function make_roster_file({ id = "real-names", name = "Real Names" } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cfp-roster-file-"));
  try {
    const generic = await build.stage(path.join(tmp, "generic"), true);
    const real = await build.stage(path.join(tmp, "real"), false);
    const read = (f) => fs.readFileSync(path.join(generic, f), "utf8");
    const files = build.game_files(read, (dir) => fs.readdirSync(path.join(generic, dir)));
    const r = spawnSync("git", ["rev-parse", "HEAD"], { cwd: build.ROOT, encoding: "utf8" });
    const roster_file = make(build, { files, read }, real, new Maps(build.ROOT), { id, name, commit: r.status === 0 ? r.stdout.trim() : "" });
    return { roster_file, json: JSON.stringify(roster_file) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (flag, fallback) => { const at = process.argv.indexOf(flag); return at === -1 ? fallback : process.argv[at + 1]; };
  const id = arg("--id", "real-names");
  const out = path.resolve(arg("--out", path.join(build.ROOT, "roster-files", `${id}.roster.json`)));
  const mb = (n) => (n / 1e6).toFixed(1);
  make_roster_file({ id, name: arg("--name", "Real Names") }).then(({ roster_file, json }) => {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, json);
    const gz = zlib.gzipSync(json, { level: 9 });
    fs.writeFileSync(`${out}.gz`, gz);
    console.log(`${out}: ${mb(Buffer.byteLength(json))} MB (${out}.gz ${mb(gz.length)} MB): "${roster_file.name}", `
      + `${Object.keys(roster_file.files).length} files, ${Object.keys(roster_file.sources).length} rosters and sources, ${Object.keys(roster_file.words).length} names. Never commit or publish it.`);
  }).catch((err) => { console.error(err); process.exit(1); });
}
