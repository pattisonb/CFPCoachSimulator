// The game's API (the routes a page calls), loaded part by part in order: a later part builds on an earlier one's.
import { api } from "./api_ns.ts";
import "./api/part1.ts";
import "./api/part2.ts";

export { api };
