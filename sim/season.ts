// The season itself (its state, the weekly sim, the saves, and what the pages read). The parts are loaded in order,
// since a later part's constants are built from an earlier one's.
import { season } from "./season_ns.ts";
import "./season/part1.ts";
import "./season/part2.ts";
import "./season/part3.ts";
import "./season/part4.ts";
import "./season/part5.ts";
import "./season/part6.ts";

export { season };
