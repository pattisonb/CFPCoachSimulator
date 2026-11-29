// The published site carries no real names (tools/build_site.ts --generic, tools/generic): a staged copy of the
// game and the app's source with the names swapped holds none of the real schools that change (one named for its
// state or city goes by that place), mascots, stadiums,
// bowls, conferences, awards, players or coaches; every real team has a lookalike; the swap is the same every time;
// and a career at a renamed school starts and plays a week on the swapped data. The repository itself is untouched.
// `node tests/test_generic_names.ts`
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as build_site from "../tools/build_site.ts";
import { check } from "../tools/generic/check.ts";
import { scrub } from "../tools/generic/scrub.ts";
import { tables } from "../tools/generic/tables.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// what the swapped game says: a career at the team given, one week played, and the team picker's list
const PLAY = `
import { host } from ${JSON.stringify(pathToFileURL(path.join(ROOT, "tools", "game_host.ts")).href)};
const [root, team, seasons] = process.argv.slice(2);
const { api } = await host(root, { env: { CFP_SEASONS_DIR: seasons, SIM_WORKERS: "1" } });
const s = api.call("POST", "/api/season", { team, seed: 11 });
api.call("POST", \`/api/season/\${s.id}/advance\`, { to: 1 });
while (api.running()) api.step(null);
const teams = api.call("GET", "/api/teams");
console.log(JSON.stringify({ season: s, week: api.call("GET", \`/api/season/\${s.id}/week/1\`), teams }));
`;

function assert(ok, message?) {
  if (!ok) throw new Error(typeof message === "function" ? message() : String(message ?? "assertion failed"));
}

function initial(word) {
  for (const ch of word) if (/\p{L}/u.test(ch)) return ch.toUpperCase();
  return "A";
}

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The first dozen names of each kind found, for a failure's message. */
const some = (found) => JSON.stringify(Object.fromEntries(Object.entries(found).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).slice(0, 12))])));

async function main() {
  const before = fs.statSync(path.join(ROOT, "data", "base_meta.json")).mtimeMs;
  const terms = scrub.terms(ROOT);
  assert(terms.people.size > 10000 && terms.phrases.size > 500, () => JSON.stringify(Object.fromEntries(Object.entries(terms).map(([k, v]) => [k, v.size]))));

  // the tables: every lookalike differs from the real name, and no two schools share one
  const maps = new scrub.Maps(ROOT);
  for (const [slug, t] of Object.entries(maps.real_teams)) {
    const made = maps.team[slug];
    assert(made.mascot !== t["mascot"], `${slug} keeps its real mascot`);
    // (a place-named school's slug is its place name, as the name it shows is)
    if (tables.PLACES.has(slug)) assert(made.slug === slug, `${slug} goes by its place name, so its slug is that name's`);
    else assert(made.slug !== slug, `${slug} keeps its real slug`);
    assert(made.school !== t["school_name"], `${slug} keeps its real full name`);
    if (tables.PLACES.has(slug)) {                 // named for its state or city: it goes by the place
      assert(made.short === t["short_name"], `${slug} is listed as a place but does not go by it`);
    } else {
      assert(made.short !== t["short_name"], `${slug} keeps its real name`);
      assert(made.abbr !== t["abbreviation"], `${slug} keeps its real abbreviation`);
    }
    assert(made.stadium !== t["stadium"]["name"], `${slug} keeps its real stadium`);
  }
  for (const field of ["short", "abbr", "slug"]) {
    const values = Object.values(maps.team).map((v) => v[field]);
    assert(new Set(values).size === values.length, `two schools share a lookalike ${field}`);
  }
  for (const [slug, made] of Object.entries(maps.team)) {
    const others = new Set(Object.entries(maps.real_teams).filter(([s]) => s !== slug).flatMap(([, t]) => [t["short_name"], t["abbreviation"]]));
    assert(!others.has(made.short) && !others.has(made.abbr), `${slug}'s lookalike is another school's real name`);
  }
  // a place-named school's address is its place name: its slug is the slug of the name it shows
  for (const slug of tables.PLACES) {
    assert(!(slug in tables.SLUGS) || tables.SLUGS[slug] === slug, `${slug} is shown by its place name, so its slug is that name's`);
  }
  for (const [real, made] of Object.entries(maps.person)) {
    const [first_real, last_real] = scrub.Names._parts(real);
    const words = made.split(/\s+/).filter(Boolean);
    assert(made !== real && initial(words[0]) === initial(first_real), () => JSON.stringify([real, made]));
    assert(!last_real || initial(words[1]) === initial(last_real), () => JSON.stringify([real, made]));      // "Van Dyke" is a V
  }
  assert(same(new scrub.Maps(ROOT).person, maps.person), "the drawn names changed between two runs");
  assert(Object.keys(tables.TEAMS).every((s) => s in maps.real_teams), "tables.TEAMS names a school the league does not have");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cfp-generic-"));
  try {
    const root = await build_site.stage(tmp, true);
    const files = build_site.game_files((f) => fs.readFileSync(path.join(root, f), "utf8"), (dir) => fs.readdirSync(path.join(root, dir)));
    let found = check.leaks(root, terms, files);
    assert(!Object.keys(found).length, () => "real names in the generic build: " + some(found));
    // the teams' identities (data/base_meta.json) and the rosters (data/engine_teams.json), both under the lookalike's slug
    const metas = json(path.join(root, "data", "base_meta.json")), filed = json(path.join(root, "data", "engine_teams.json"))["teams"];
    const real_filed = json(path.join(ROOT, "data", "engine_teams.json"))["teams"];
    assert(!("notre-dame" in metas) && !("notre-dame" in filed), "a real slug is still a key");
    // a school goes by its town, with a mascot of its own and colors of its own (tables.TEAM_COLORS)
    const team = metas["south-bend"];
    assert(team["short_name"] === "South Bend" && team["abbreviation"] === "SBN" && team["slug"] === "south-bend" && team["mascot"] === "Leprechauns", team["short_name"]);
    assert(filed["south-bend"]["name"] === "South Bend" && filed["south-bend"]["abbreviation"] === "SBN");
    const real = json(path.join(ROOT, "data", "base_meta.json"))["notre-dame"];
    assert(team["colors"]["primary"]["hex"] === tables.TEAM_COLORS["notre-dame"].primary[1] && team["colors"]["primary"]["hex"] !== real["colors"]["primary"]["hex"]);
    assert(filed["south-bend"]["colors"]["primary"] === tables.TEAM_COLORS["notre-dame"].primary[1]);
    const kept = metas["memphis"];          // a big city's school keeps the city's name, and its slug is that name
    assert(kept["short_name"] === "Memphis" && kept["mascot"] === "Tomcats" && kept["abbreviation"] === "MPH", kept["short_name"]);
    assert(kept["school_name"] === "Memphis University");
    const states = fs.readFileSync(path.join(root, "ui", "src", "states.ts"), "utf8");      // the app's list of states
    assert(states.includes('TX: "Texas"') && states.includes('MT: "Montana"') && states.includes('RI: "Rhode Island"'), "a state lost its name to a school's swap");
    assert(!fs.readFileSync(path.join(root, "sim", "season", "part1.ts"), "utf8").includes('"Montana": "MT"'), "an FCS school kept its state's name");
    const aw = fs.readFileSync(path.join(root, "sim", "awards.ts"), "utf8");
    assert(aw.includes('Bear\\" Hollins Award') && aw.includes("Sorensen-Pike Receiver"), "an award named for a person lost its lookalike to an FCS school's swap");
    assert(!/"(Bryant|Howard)"/.test(fs.readFileSync(path.join(root, "sim", "season", "part1.ts"), "utf8")), "an FCS school that shares a surname kept its name");
    assert(kept["colors"]["primary"]["hex"] === tables.TEAM_COLORS["memphis"].primary[1]);
    const players = (t) => [...t["offense"], ...t["defense"]];
    assert(players(filed["south-bend"]).length === players(real_filed["notre-dame"]).length);
    assert(same(players(filed["south-bend"]).map((p) => p["ratings"]), players(real_filed["notre-dame"]).map((p) => p["ratings"])));   // only the names change
    assert(players(filed["south-bend"]).every((p, i) => p["name"] !== players(real_filed["notre-dame"])[i]["name"]), "a player kept his name");

    // the swapped game plays: a career at a renamed school, one week
    const play = path.join(tmp, "play.mjs");
    fs.writeFileSync(play, PLAY);
    const r = spawnSync(process.execPath, [play, root, "south-bend", path.join(tmp, "seasons")], { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
    assert(r.status === 0, () => String(r.stderr || r.error).slice(-2000));
    const out = JSON.parse(r.stdout.trim().split("\n").pop());
    assert(out["season"]["team_name"] === "South Bend", () => JSON.stringify(out["season"]));
    const said = path.join(tmp, "said");
    fs.mkdirSync(said);
    fs.writeFileSync(path.join(said, "said.html"), r.stdout);      // (a suffix check.ts reads whole, comments and all)
    found = check.leaks(said, { ...terms, people: new Set() }, ["said.html"]);     // people: a drawn recruit may share a common real name
    assert(!Object.keys(found).length, () => "real names in what the game says: " + some(found));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  assert(fs.statSync(path.join(ROOT, "data", "base_meta.json")).mtimeMs === before, "the repository's data was touched");
  console.log("test_generic_names: ok");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack : err);
  process.exit(1);
});
