// The whole game for a host (the browser's worker, a Node script): every module loaded and registered, and the few
// things a host sets before it calls the API:
//   - how files are read and written: `files.set_reader(fn)` and `files.set_store({write, exists, remove, remove_dir,
//     list, mtime})` (engine/files.ts), paths from the project's root;
//   - gzip for a career's save file: `career.zip = { gzip(bytes), gunzip(bytes, most) }`;
//   - optionally `season.play_jobs`, to share a week's games out to helpers.
// Custom coaches are files like the rest (data/coaches/<id>.json), through the file store.
import * as files from "../engine/files.ts";
import { modules } from "../engine/modules.ts";
import { api as engine } from "../engine/api.ts";
import { game_scale } from "../teamdata/game_scale.ts";
import { ratings } from "../teamdata/ratings.ts";
import "../teamdata/build_teams.ts";
import "../teamdata/rosters.ts";
import * as game_job from "../sim/game_job.ts";
import "../sim/polls.ts";
import "../sim/awards.ts";
import "../sim/bowls.ts";
import "../sim/teamnames.ts";
import "../sim/fcs_names.ts";
import { coaches } from "../sim/coaches.ts";
import "../sim/form.ts";
import "../sim/grade.ts";
import "../sim/news.ts";
import "../sim/schedule_gen.ts";
import { season } from "../sim/season.ts";
import { position_fit } from "../career/position_fit.ts";
import "../career/recruits.ts";
import "../career/clear.ts";
import "../career/grades.ts";
import "../career/word.ts";
import "../career/promises.ts";
import "../career/ability_goals.ts";
import "../career/league.ts";
import "../career/coach_names.ts";
import "../career/programs.ts";
import "../career/carousel.ts";
import "../career/persona.ts";
import "../career/scenes.ts";
import "../career/prospects.ts";
import "../career/headquarters.ts";
import "../career/office.ts";
import "../career/league_fill.ts";
import "../career/league_file.ts";
import { career } from "../career/career.ts";
import { recruiting } from "../career/recruiting.ts";
import { offseason } from "../career/offseason.ts";
import { api } from "./api.ts";

// the modules that do not register themselves
const early = { game_scale, ratings, position_fit, game_job };
for (const [name, ns] of Object.entries(early)) modules[name] = ns;
// a save from before has its recruits' reads worked out again by recruiting's own (teamdata/old_saves.ts)
game_scale.modules.recruiting = recruiting;

// a custom coach is a file: data/coaches/<id>.json
coaches.store = {
  read: (id) => (files.exists(coaches._path(id)) ? files.read_text(coaches._path(id)) : null),
  write: (id, text) => files.write_text(coaches._path(id), text),
  remove: (id) => files.remove(coaches._path(id)),
  list: () => files.list_dir(coaches.COACHES_DIR).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)),
};

export { api, engine, files, modules, season, recruiting, offseason, career, coaches };
