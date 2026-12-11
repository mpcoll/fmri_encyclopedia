/** Minimal types for the Node file API used by tests that read shipped demo data (the project has no @types/node). */
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array & { buffer: ArrayBuffer };
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function appendFileSync(path: string, data: string): void;
  export function readdirSync(path: string, options: { recursive: true }): string[];
}
