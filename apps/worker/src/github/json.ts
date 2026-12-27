/** Un campo de un JSON ajeno, sin fiarse de su forma. */
export const at = (value: unknown, ...path: string[]): unknown => {
  let v = value;
  for (const key of path) {
    if (typeof v !== 'object' || v === null || !Object.hasOwn(v, key)) return undefined;
    v = Reflect.get(v, key);
  }
  return v;
};
export const isId = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
