---
name: notipple
description: Install, configure, migrate to, or debug Notipple toast notifications in browser JavaScript, TypeScript, React, and SSR apps. Use for Notipple stacks, promise feedback, swipe dismissal, RTL, custom styling, or missing and duplicate toasts.
---

# Notipple integration

Inspect the target app's package manager, client entry point, global styles, existing notification service and error handling. Prefer its conventions. When migrating, preserve the public wrapper and replace its implementation first. Do not remove another library while callers still use it.

## Wire one viewport

Check the installed version and read its index.d.ts and react.d.ts if available. Use the project package manager and the upstream Git dependency `github:amirrivand/notipple` if no registry release is available. Import `notipple/style.css` once from a global style entry. There is no automatic style injection.

For React 18+ put this in a persistent client boundary. Pass options directly to the options prop. Keep the options object and stack identity stable across renders.

```jsx
"use client";
import { Toaster } from "notipple/react";

const options = Object.freeze({ position: "bottom-right", duration: 5000 });

export function Notifications() {
  return <Toaster options={options} />;
}
```

For plain JavaScript, mount once after the body exists. Retain the viewport and call `viewport.destroy()` on teardown.

```js
import { toast } from "notipple";
const viewport = toast.mount(document.body, { position: "bottom-right" });
```

Both imports share the same toast instance. Never mount that instance twice. For isolated areas, create a stable `createStack(defaults)` instance, mount it separately, and send messages through that same instance. Server calls do not enqueue messages. Trigger feedback from client events or completed mutations, outside render.

## Connect real outcomes

- Import `{ toast }` from `notipple` in handlers. Pass a string to toast, info, success, warning, error or loading. Keep user-facing text localized. Preserve server-message filtering and avoid exposing raw errors or private values.
- Use `toast.promise(task, { loading, success, error })` with an actual Promise. Success and error may be formatters returning strings. Handle the original rejection. Do not report the same error again in catch. Convert failed HTTP responses into rejections at the request layer if needed.
- For manual progress use `const id = toast.loading("Saving…")` then `toast.success("Saved", { id })` or `toast.error("Save failed", { id })`. Settle every branch. A plain update without type can retain loading. Reusing an ID merges fields. Clear stale fields explicitly. Dismiss only the intended ID.
- Actions take `{ label, onClick(event) }`. Call event.preventDefault() before awaiting work to keep the toast open. Custom render(item, dismiss) must return a DOM Node, even in React. Use textContent for untrusted strings.
- Use dir="auto" (default) for mixed languages. Set dir on an individual message for leading Latin acronyms or numeric text. Set label and closeLabel for localized stacks. Use --notipple-* CSS variables on .notipple-stack. Keep an accessible dismissal route for persistent messages. Avoid hiding critical form errors solely inside transient notifications.

## Progress, dialogs and custom UI

- Use toast.progress(message, percent, { id }) for measured progress. Update the same ID and settle with success or error. Native toast.fetch(input, messages, init?) returns a Response and rejects on non-2xx. Handle rejections.
- Reuse the app's Axios instance via const request = toast.fetch.withClient(api) then request(url, messages, config), or toast.fetch(url, { ...messages, client: api }, config). For inferred types use toast.fetch(() => api.get(url), messages). Preserve client status rules and interceptor outputs. Avoid duplicate error feedback. Axios is optional.
- Mount before awaiting toast.prompt(message, options) for string or null, toast.approve or toast.confirm for boolean, and toast.alert for void. Treat cancellation explicitly. Do not patch browser globals by default. Only use toast.installDialogs({prompt:true,alert:true}) when all callers can await the results. Retain the restore function. Native synchronous contracts change.
- Use parts for scoped className and style, icons for fresh DOM nodes, render for toast markup and dialog.customize for live controls. Preserve focus and keyboard actions. Test touch, vertical scroll, horizontal swipe and pointer cancellation. Mark custom controls with data-notipple-no-swipe.

## Verify the change

Exercise success and failure and check for one notification per event. Verify keyboard dismissal with focus inside a card and check narrow layouts. For lifecycle changes, test remounting and timer cleanup. If missing, inspect [data-notipple-stack], [data-notipple-toast], the CSS import and whether the caller used the mounted stack. If timers stall, check loading, Infinity, hover, focus, a hidden tab or a covered card. Report checks performed and any unverified paths.
