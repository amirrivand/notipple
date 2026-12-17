import type { Stack, StackOptions } from "./index.js";
export * from "./index.js";
export interface ToasterProps {
  stack?: Stack;
  options?: StackOptions;
  container?: HTMLElement | null;
}
export function Toaster(props: ToasterProps): null;
