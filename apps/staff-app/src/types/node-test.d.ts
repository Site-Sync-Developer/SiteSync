/** Minimal types so the Node test runner typechecks without @types/node. */
declare module 'node:assert/strict' {
  export function equal(actual: unknown, expected: unknown, message?: string): void;
  export function throws(block: () => unknown, message?: string): void;
  const assert: {
    equal: typeof equal;
    throws: typeof throws;
  };
  export default assert;
}

declare module 'node:test' {
  export function test(name: string, fn: () => void | Promise<void>): void;
}
