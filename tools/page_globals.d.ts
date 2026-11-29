// What the browser scripts (roster_file_compare.ts, speed_sweep.ts) put on a page's window for themselves, and NodeList
// iteration for the code they run there (the root tsconfig's lib has DOM without DOM.Iterable). Types only.
/// <reference lib="dom.iterable" />
interface Window {
  __rosterFile: any;
  __sweep: any;
  __call: any;
  __pwned: any;
  __rosterFileApp: any;
  RosterFile: any;
}
