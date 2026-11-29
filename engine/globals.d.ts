// What the game's TypeScript takes as given. The port's dicts are untyped (a Python dict is any shape), so the values
// and entries of one are `any`, as Python would hand them back, not the `unknown` the standard library infers.
interface ObjectConstructor {
  values(o: any): any[];
  entries(o: any): [string, any][];
}
