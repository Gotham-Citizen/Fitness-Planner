// Minimal types for the vinext/next `next/headers` shim used by app/layout.tsx.
declare module "next/headers" {
  export function cookies(): Promise<{
    get(name: string): { value: string } | undefined
  }>
  export function headers(): Promise<Headers>
}
