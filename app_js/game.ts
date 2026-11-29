// The whole game for a host (the browser's worker, a Node script): every module loaded and registered, and the few
// things a host sets before it calls the API:
//   - how files are read and written: `files.set_reader(fn)` and `files.set_store({write, exists, remove, remove_dir,
//     list, mtime})` (engine_js/files.ts), paths from the project's root;
//   - gzip for a career's save file: `career.zip = { gzip(bytes), gunzip(bytes, most) }`;
//   - optionally `season.play_jobs`, to share a week's games out to helpers.
// Custom coaches are files like the rest (data/coaches/<id>.json), through the file store.
import * as files from "../engine_js/files.ts";
import { modules } from "../engine_js/modules.ts";
import { api as engine } from "../engine_js/api.ts";
import { game_scale } from "../teamdata_js/game_scale.ts";
import { ratings } from "../teamdata_js/ratings.ts";
import "../teamdata_js/build_teams.ts";
import "../teamdata_js/rosters.ts";
import * as game_job from "../sim_js/game_job.ts";
import "../sim_js/polls.ts";
import "../sim_js/awards.ts";
import "../sim_js/bowls.ts";
import "../sim_js/teamnames.ts";
import "../sim_js/fcs_names.ts";
import { coaches } from "../sim_js/coaches.ts";
import "../sim_js/form.ts";
import "../sim_js/grade.ts";
import "../sim_js/news.ts";
import "../sim_js/schedule_gen.ts";
import { season } from "../sim_js/season.ts";
import { position_fit } from "../career_js/position_fit.ts";
import "../career_js/recruits.ts";
import "../career_js/clear.ts";
import "../career_js/grades.ts";
import "../career_js/word.ts";
import "../career_js/promises.ts";
import "../career_js/ability_goals.ts";
import "../career_js/league.ts";
import "../career_js/coach_names.ts";
import "../career_js/programs.ts";
import "../career_js/carousel.ts";
import "../career_js/persona.ts";
import "../career_js/scenes.ts";
import "../career_js/prospects.ts";
import "../career_js/headquarters.ts";
import "../career_js/office.ts";
import "../career_js/league_fill.ts";
import "../career_js/league_file.ts";
import { career } from "../career_js/career.ts";
import { recruiting } from "../career_js/recruiting.ts";
import { offseason } from "../career_js/offseason.ts";
import { api } from "./api.ts";

// the modules that do not register themselves
const early = { game_scale, ratings, position_fit, game_job };
for (const [name, ns] of Object.entries(early)) modules[name] = ns;
// a save from before has its recruits' reads worked out again by recruiting's own (teamdata_js/old_saves.ts)
game_scale.modules.recruiting = recruiting;

// a custom coach is a file: data/coaches/<id>.json
coaches.store = {
  read: (id) => (files.exists(coaches._path(id)) ? files.read_text(coaches._path(id)) : null),
  write: (id, text) => files.write_text(coaches._path(id), text),
  remove: (id) => files.remove(coaches._path(id)),
  list: () => files.list_dir(coaches.COACHES_DIR).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)),
};

export { api, engine, files, modules, season, recruiting, offseason, career, coaches };
