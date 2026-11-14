declare module '*.sql?raw' {
  const source: string;
  export default source;
}

declare const __D1_MIGRATIONS__: Array<{ name: string; queries: string[] }>;
