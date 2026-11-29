// The offseason's namespace: the offseason is kept as the parts in career/offseason/ (loaded in order), each
// putting its functions, constants and module variables on this one object (engine/PORTING.md, "Big Files in Parts").
import { modules } from "../engine/modules.ts";

export const offseason: Record<string, any> = {};
modules.offseason = offseason;
