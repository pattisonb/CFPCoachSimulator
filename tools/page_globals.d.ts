// What the browser scripts (skin_compare.ts, speed_sweep.ts) put on a page's window for themselves, and NodeList
// iteration for the code they run there (the root tsconfig's lib has DOM without DOM.Iterable). Types only.
/// <reference lib="dom.iterable" />
interface Window {
  __skin: any;
  __sweep: any;
  __call: any;
  __pwned: any;
  __skinApp: any;
  Skin: any;
}
