"use client";

import { useEffect } from "react";
import { toast } from "./index.js";

export function Toaster({ stack = toast, options, container } = {}) {
  useEffect(() => {
    const viewport = stack.mount(container ?? document.body, options);
    return viewport.destroy;
  }, [stack, container, options]);
  return null;
}

export { createStack, toast } from "./index.js";
