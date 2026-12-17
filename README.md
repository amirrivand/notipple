# Notipple

**Animated notifications that follow the language of each message.** One stack can show a Persian alert, an English action and a live upload without switching the direction of your app.

![Notipple in Chrome with light English notifications and dark Persian notifications](https://raw.githubusercontent.com/amirrivand/notipple/main/docs/preview.png)

**Zero runtime dependencies** · **Optional React 18+** · **TypeScript declarations** · **MIT**

[Quick start](#quick-start) · [React](#react) · [RTL and LTR](#rtl-and-ltr) · [Async feedback](#async-feedback) · [Axios](#bring-your-own-axios-instance) · [Dialogs](#dialogs) · [Touch](#touch-controls) · [Styling](#design-your-own-stack) · [API](#api) · [Agent skill](#agent-skill)

## Quick start

Install the current source from GitHub with npm.

```sh
npm install github:amirrivand/notipple
```

With a bundler, import the stylesheet once and mount after the document body exists.

```js
import { toast } from "notipple";
import "notipple/style.css";

const viewport = toast.mount();

toast.success("Your site is live", {
  description: "Published to production.",
});
```

For native browser modules, serve `index.js`, `dialogs.js` and `style.css` together. Link the CSS with `<link rel="stylesheet" href="./style.css">` and import `{ toast }` from `"./index.js"` in a module script.

Hover, focus or tap to expand the stack. Swipe a card sideways or focus a control inside it and press Escape to dismiss. The ring shows the time left. Covered messages wait their turn, and timers pause while you interact or leave the tab. Motion respects the user's reduced-motion preference.

## React

Mount one `<Toaster />` near the app root. It handles setup and cleanup for the same `toast` singleton used by plain JavaScript.

```jsx
"use client";

import { Toaster, toast } from "notipple/react";
import "notipple/style.css";

const options = Object.freeze({ position: "bottom-right", duration: 5000 });

export default function App() {
  return (
    <>
      <Toaster options={options} />
      <button onClick={() => toast.info("Welcome back")}>Say hello</button>
    </>
  );
}
```

Use a client boundary in server-rendered apps. Calls on the server do nothing. Client messages sent before mounting are queued. Keep `options`, `container` and `stack` stable across renders to avoid restarting timers.

## RTL and LTR

The default `dir: "auto"` uses the first strong character of the title to orient the card. The description and action label resolve their own directions. Text aligns to its reading edge. The stack stays anchored where you put it.

```js
toast.success("تغییرات ذخیره شد");
toast.info("Invoice ready", { description: "شماره فاکتور ۱۲۳" });
toast.info("PDF آماده است", { dir: "rtl" });
toast.info("2026-12-17", { dir: "ltr" });
```

Force a direction for ambiguous text, identifiers or leading acronyms. To localize the entire viewport, set defaults on the stack and override individual messages as needed.

```js
import { createStack } from "notipple";

const notify = createStack({
  dir: "rtl",
  label: "اعلان‌ها",
  closeLabel: "بستن",
  position: "top-right",
  theme: "dark",
});

notify.mount();
notify.success("گزارش آماده است");
notify.info("Download complete", { dir: "ltr" });
```

In React, pass the instance to `<Toaster stack={notify} />` and omit `notify.mount()`.

## Async feedback

### Follow a promise

Pass an actual Promise. Notipple updates the same card and preserves the original result or rejection. Your caller still handles failures.

```ts
async function publish(saveDraft: () => Promise<{ title: string }>) {
  return toast.promise(saveDraft(), {
    loading: "Publishing…",
    success: (draft) => "Published " + draft.title,
    error: "Could not publish the draft",
  });
}
```

### Update a message in place

```js
const id = toast.loading("Uploading…");
toast.loading("Uploading… 75%", { id });
toast.success("Upload complete", { id });
```

Reusing an ID merges options. Use an explicit status to leave loading. A late promise result cannot replace a message that was dismissed or updated in the meantime.

### Offer an action

```ts
function showUndo(restoreDraft: () => void) {
  toast.info("Draft archived", {
    duration: 8000,
    action: { label: "Undo", onClick: () => restoreDraft() },
  });
}
```

Actions dismiss by default. Call `event.preventDefault()` synchronously to keep the message open.

### Circular progress

Pass a percentage from your upload or download callback. The meter clamps values to 0–100 and stays visible until you finish or dismiss it.

```js
const transfer = toast.progress("Uploading", 0);
toast.progress("Uploading", 63, { id: transfer });
toast.success("Upload complete", { id: transfer });
```

### Fetch with feedback

`toast.fetch(input, messages, init?)` resolves with a Response. Network failures and non-2xx responses reject. HTTP errors carry the response in `error.response`. A successful request means headers arrived. Use `toast.promise` around the full operation if parsing or processing should also count.

```js
async function getProfile() {
  const response = await toast.fetch("/api/profile", {
    loading: "Loading profile…",
    success: "Profile loaded",
    error: "Could not load profile",
  }, { credentials: "same-origin" });
  return response.json();
}
```

### Bring your own Axios instance

Use your existing instance to keep its base URL, headers, interceptors, cancellation and status policy. Axios remains optional. Bind once per stack or pass a client for a single call.

```ts
import type { AxiosInstance, AxiosResponse } from "axios";
import { toast } from "notipple";

type Profile = { name: string };

export function profileRequests(api: AxiosInstance) {
  const request = toast.fetch.withClient(api);
  const messages = {
    loading: "Loading profile…",
    success: "Profile loaded",
    error: "Could not load profile",
  };

  return {
    load: (signal: AbortSignal) =>
      request<AxiosResponse<Profile>>("/me", messages, { signal }),
    refresh: () =>
      toast.fetch("/me", { ...messages, client: api }, { params: { fresh: true } }),
    rename: (name: string) =>
      toast.fetch(() => api.patch<Profile>("/me", { name }), {
        ...messages,
        success: ({ data }) => "Saved " + data.name,
      }),
  };
}
```

With a client, the third argument is client configuration (for Axios use `data` for the body). Notipple calls `client.request({ ...config, url })` and passes the resolved value or rejection through unchanged. A response interceptor may return the data directly. Match your result type to that contract. For automatic result inference, use the callback form with your typed client method. If you already started the request, use `toast.promise`. Cancellation follows the error path. Avoid duplicate error notifications from interceptors.

## Dialogs

Mount the stack first. Dialogs open one at a time using the browser's modal dialog element. Escape cancels. Destroying the viewport cancels pending requests.

```js
async function requestApproval() {
  const name = await toast.prompt("Project name", {
    defaultValue: "Aurora",
    required: true,
    acceptLabel: "Next",
  });
  if (name === null) return;
  const approved = await toast.approve("Publish " + name + "?", {
    acceptLabel: "Publish",
    cancelLabel: "Go back",
  });
  if (approved) await toast.alert("Approval received");
  return approved;
}
```

`prompt` returns a string or null. `approve` and `confirm` return a boolean. `alert` resolves when dismissed. All four are asynchronous. Approval records a UI choice only. Enforce permissions on your server.

### Optional window integration

Prefer calling the stack directly. In an app where you control **all callers**, you can temporarily replace selected browser functions. Existing synchronous code will receive a Promise. Audit third-party scripts too. Native TypeScript declarations stay synchronous, so use the typed stack methods in TypeScript.

```js
const restore = toast.installDialogs({ prompt: true, alert: true });
try {
  const name = await window.prompt("Your name", "Sam");
  if (name !== null) await window.alert("Welcome, " + name);
} finally {
  restore();
}
```

Only explicitly selected functions change. Destroying the viewport also restores them. Native window.confirm stays untouched.

## Touch controls

Tap the front card to expand a stack and tap outside to collapse. Drag horizontally to dismiss in either direction. A quick flick counts toward the threshold. Vertical movement remains available for scrolling. Set `swipeThreshold` to a fraction of card width (default 0.28), or turn off `swipe` or `tapToExpand`. Add `data-notipple-no-swipe` to interactive custom content. Coarse pointers get 44px minimum control targets.

## API

| Call | Result |
| --- | --- |
| `toast(message, options?)` | Shows a string and returns a string or numeric ID |
| `toast.info`, `toast.success`, `toast.warning`, `toast.error`, `toast.loading` | Same arguments, explicit status |
| `toast.promise(task, options)` | Returns a promise with the original outcome |
| `toast.dismiss(id)` / `toast.dismiss()` | Dismiss one / all messages in this stack |
| `createStack(defaults?)` | Returns an independent callable stack |
| `toast.mount(parent?, options?)` | Returns `{ element, destroy }`. Parent defaults to document.body |

Mount each instance once. `viewport.destroy()` removes the viewport and stops timers. Call `toast.dismiss()` first if you also want to discard queued messages.

### Options

| Scope | Options | Defaults or behavior |
| --- | --- | --- |
| Stack | `position` | `top-center`. Combine top or bottom with left, center or right |
| Stack | `theme`, `visible`, `gap` | `light` or `dark`, 3 folded layers, 10px between expanded cards |
| Stack | `expand`, `swipe` | Initially folded, swipe enabled |
| Stack | `label`, `closeLabel` | Notifications, Dismiss |
| Both | `dir`, `duration` | `auto`, 10000 ms. Use `Infinity` to persist |
| Both | `progress`, `closeButton` | Both enabled. Loading has no timeout |
| Both | `style`, `render` | Inline styles or custom content |
| Message | `id`, `type`, `description`, `action`, `className` | Update by ID, set status, add detail or controls |
| Message | `onDismiss`, `onAutoClose` | Manual dismissal and timeout respectively |

### Styling and custom content

Load overrides after the package stylesheet. Stack styles target the viewport. Message styles and `className` target the content.

```css
.notipple-stack {
  --notipple-width: 380px;
  --notipple-radius: 20px;
  --notipple-offset: 24px;
  --notipple-success: #13864d;
  font-family: inherit;
}
```

Other variables use the same `--notipple-` prefix with `bg`, `fg`, `muted`, `border`, `shadow`, `z`, `speed`, `ease`, `info`, `warning` and `error`.

```js
toast("Build complete", {
  render(item, dismiss) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.message + " · Dismiss";
    button.onclick = dismiss;
    return button;
  },
  closeButton: false,
});
```

Custom renderers return a DOM node, including when mounted through React. The progress ring belongs to the built-in icon.

### Design your own stack

Use CSS variables for shared values, parts for individual elements, and render functions for custom markup. This example replaces the rounded glass treatment with a compact monochrome design.

```js
import { createStack } from "notipple";

const inbox = createStack({
  style: {
    "--notipple-radius": "8px",
    "--notipple-shadow": "none",
    "--notipple-speed": "180ms",
    "--notipple-primary": "#4338ca",
    "--notipple-backdrop": "rgb(15 23 42 / 45%)",
  },
  parts: {
    card: { style: { background: "white", borderInlineStart: "4px solid #222" } },
    title: { className: "inbox-title", style: { fontWeight: "700" } },
    badge: { style: { background: "#222", borderRadius: "6px" } },
    progress: { style: { stroke: "#222" } },
    dialog: { style: { borderRadius: "12px" } },
    input: { className: "inbox-input" },
  },
  icons: { success: () => document.createTextNode("✓") },
  dialog: {
    cancelLabel: "Back",
    customize({ input }) { input.maxLength = 80; },
  },
});
inbox.mount();
inbox.success("Message delivered");
```

Each part accepts `className` and `style`. Target it in CSS using `[data-notipple-part="title"]`. Message or dialog parts override stack defaults. Keep positioning and transforms on the card available to the layout engine.

| Surface | Part names |
| --- | --- |
| Viewport and notifications | stack, card, content, badge, body, title, description, action, close, progress |
| Dialogs | dialog, form, dialogTitle, dialogDescription, input, controls, accept, cancel |

Set `icons` by status or supply an individual `icon(item)` returning a fresh DOM node. Use `icon: null` to hide the status badge. For dialogs, `customize` receives the live elements before opening. Reorder or wrap them while retaining form submission, focus and cancellation. The `--notipple-touch-size` variable adjusts coarse-pointer target size.

## Agent skill

Give your IDE agent the integration rules, examples and troubleshooting steps for Notipple. From your app directory, select the agents you use.

```sh
npx skills add amirrivand/notipple --skill notipple
```

For a project with Codex, Cursor and Claude Code, select them explicitly.

```sh
npx skills add amirrivand/notipple --skill notipple -a codex -a cursor -a claude-code
```

For manual installation, copy [skills/notipple](https://github.com/amirrivand/notipple/tree/main/skills/notipple) into your agent's skills directory, preserving the folder and SKILL.md. The skill is separate from the runtime package.

> Use the notipple skill to add one toast stack to my app. Show a loading message during export, update it on success or failure, and verify English and Persian in the same stack.

**For LLMs** · [Compact reference](https://raw.githubusercontent.com/amirrivand/notipple/main/llms.txt) · [Skill instructions](https://github.com/amirrivand/notipple/blob/main/skills/notipple/SKILL.md) · [Core types](https://github.com/amirrivand/notipple/blob/main/index.d.ts) · [React types](https://github.com/amirrivand/notipple/blob/main/react.d.ts)

## Development

Use Node.js 24 and run `npm install`, `npm test` and `npm pack --dry-run` from the repository root. The package ships ES modules directly.

[MIT](https://github.com/amirrivand/notipple/blob/main/LICENSE) © Amir Mohammad Rivand
