// The API's namespace: the API is kept as the parts in app/api/ (loaded in order), each putting its functions,
// constants and module variables on this one object (engine/PORTING.md, "Big Files in Parts").
import { modules } from "../engine/modules.ts";

export const api: Record<string, any> = {};
modules.api = api;
