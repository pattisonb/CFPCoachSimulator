import { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import Button from "../Button/index.tsx";
import Tooltip from "../Tooltip/index.tsx";
import { gameRosterFile } from "../../gameClient.ts";
import { RosterFileError, available, current, failure, install, remove } from "../../rosterFile.ts";
import { messages as m } from "./messages.ts";
import "./index.css";

interface Props {
  /** something to say about a roster file (a file that was not taken, a roster file older than the game), or null: nothing */
  onNote: (note: string | null) => void;
}

/**
 * Roster files on the start screen: Load a Roster File (a file picker), or the name of the roster file that is on with Remove Roster File at its
 * end. Loading or removing one starts the page again. What there is to say goes to `onNote` (the page shows it).
 * Shows nothing where the game takes no roster file (`npm run dev`).
 */
export default function RosterFileControl({ onNote }: Props) {
  const [rosterFile] = useState(current);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // why the game took the last roster file off, said once; and, once the game is up, whether this one fits this version
  useEffect(() => {
    const why = failure();
    if (why) onNote(m.failed(why));
    if (!rosterFile) return;
    let live = true;
    void gameRosterFile().then((r) => {
      if (!live || !r) return;
      if (r.missed || window.__rosterFileApp?.missed) onNote(m.missed);
      else if (r.stale) onNote(m.stale);
    });
    return () => {
      live = false;
    };
  }, [rosterFile, onNote]);

  if (!available()) return null;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    onNote(null);
    try {
      await install(file);
      location.reload();
    } catch (e) {
      setBusy(false);
      onNote(e instanceof RosterFileError ? e.message : String((e as Error).message || e));
    }
  };

  const takeOff = async () => {
    setBusy(true);
    await remove();
    location.reload();
  };

  if (rosterFile)
    return (
      <span className="roster-file-control">
        <Tooltip title={m.tipTitle} text={m.onTip}>
          <span className="roster-file-control__on">{m.on(rosterFile.name)}</span>
        </Tooltip>
        <Tooltip title={m.remove} text={m.removeTip}>
          <button
            type="button"
            className="roster-file-control__remove"
            aria-label={m.remove}
            disabled={busy}
            onClick={takeOff}
          >
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </Tooltip>
      </span>
    );

  return (
    <Tooltip title={m.tipTitle} text={m.tip}>
      <Button variant="outline" disabled={busy} onClick={() => picker.current?.click()}>
        {busy ? m.reading : m.load}
      </Button>
      <input
        ref={picker}
        className="roster-file-control__file"
        type="file"
        accept=".json,.gz,application/json,application/gzip"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // the same file can be picked again
          void pick(file);
        }}
      />
    </Tooltip>
  );
}
