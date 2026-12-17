# Notipple

Small, animated notification stacks for the browser. The core is plain JavaScript with no runtime dependencies. React is optional. Includes TypeScript declarations, swipe dismissal, keyboard controls, RTL and reduced motion.

## Install

```sh
npm install notipple
```

## JavaScript

```js
import { toast } from "notipple";
import "notipple/style.css";

const viewport = toast.mount();
toast.success("Saved", { description: "Your changes are ready." });
// Call viewport.destroy() when removing the UI.
```

For native browser modules, load style.css with a stylesheet link and import index.js by URL. Mount after the document body exists.

## React 18+

```jsx
"use client";
import { Toaster, toast } from "notipple/react";
import "notipple/style.css";

export default function App() {
  return (
    <>
      <Toaster />
      <button onClick={() => toast.info("Welcome")}>Notify</button>
    </>
  );
}
```

Mount once per stack. Use either Toaster or mount(). Toaster accepts stack, options and container. Keep their references stable to avoid remounting and restarting timers. Calls on the server do nothing. Client messages queued before mount appear when the viewport mounts.

## Updates and actions

```js
const id = toast.loading("Uploading");
toast.success("Uploaded", {
  id,
  action: { label: "Open", onClick: () => location.assign("/files") },
});
toast.warning("Storage almost full", { duration: Infinity });
toast.error("Connection lost");
toast.dismiss(id); // omit the ID to clear all
```

An existing ID merges options. Loading stays until updated or dismissed. Call event.preventDefault() synchronously in an action to keep the toast open. Use onDismiss for manual closes and onAutoClose for timeouts.

```js
const data = await toast.promise(saveDraft(), {
  loading: "Saving…",
  success: result => "Saved " + result.title,
  error: "Could not save",
});
```

The promise keeps the original result or rejection. Handle errors in the caller.

## Customize

```js
import { createStack } from "notipple";

const notify = createStack({
  dir: "rtl",
  label: "اعلان‌ها",
  closeLabel: "بستن",
  position: "bottom-center",
  theme: "dark",
  duration: 5000,
  visible: 3,
  gap: 12,
  style: { "--notipple-width": "380px", "--notipple-success": "#159957" },
});
notify.mount();
notify.success("ذخیره شد");
```

Use top or bottom with left, center or right. Defaults are top-center, light, 10 seconds, three visible layers and the document direction. Set expand for an open stack. Disable swipe, progress or closeButton individually. Hover, focus or tap to expand. Press Escape within a notification or swipe horizontally to dismiss. Timers pause during interaction, while covered and in hidden tabs.

CSS variables use the --notipple- prefix with width, offset, z, radius, shadow, bg, fg, muted, border, speed, ease, info, success, warning and error. Override .notipple-stack for typography. Per-message className and style apply to the content. Use render(item, dismiss) to return a custom DOM node. The countdown ring uses the built-in icon.

See index.d.ts for the full options. Run npm install and npm test with Node 24 to develop. No build step is required.

## Author

Amir Mohammad Rivand

## License

[MIT](./LICENSE) © 2026 Amir Mohammad Rivand
