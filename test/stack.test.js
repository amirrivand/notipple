import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createElement, StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { createStack } from "notipple";
import { Toaster } from "notipple/react";

function browser() {
  const { window } = new JSDOM(
    "<!doctype html><html dir=rtl><body></body></html>",
    { pretendToBeVisual: true },
  );
  Object.assign(globalThis, {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  return createStack();
}
afterEach(() => {
  globalThis.window?.close();
  delete globalThis.window;
  delete globalThis.document;
});
const cards = () => document.querySelectorAll("[data-notipple-toast]");

test("server rendering needs no DOM", () => {
  const toast = createStack();
  toast("server");
  assert.equal(renderToString(createElement(Toaster, { stack: toast })), "");
});
test("queued messages, safe text, actions and updates", () => {
  const toast = browser();
  const id = toast.loading("Pending");
  const view = toast.mount();
  assert.equal(view.element.dir, "rtl");
  toast.success("<img>", {
    id,
    action: { label: "Keep", onClick: (e) => e.preventDefault() },
  });
  assert.equal(cards().length, 1);
  assert.equal(document.querySelector("img"), null);
  document.querySelector(".notipple-action").click();
  assert.equal(cards().length, 1);
  document.querySelector(".notipple-close").click();
  assert.equal(cards().length, 0);
  view.destroy();
});
test("late results cannot overwrite a newer message", async () => {
  const toast = browser();
  const view = toast.mount();
  const job = toast.promise(Promise.resolve(42), {
    id: 1,
    loading: "Pending",
    success: String,
    error: "Failure",
  });
  toast.info("New", { id: 1 });
  assert.equal(await job, 42);
  assert.equal(cards()[0].textContent, "New");
  view.destroy();
});
test("covered messages wait for the front card", async () => {
  const toast = browser();
  const view = toast.mount();
  const done = new Promise((resolve) =>
    toast("First", { duration: 20, onAutoClose: resolve }),
  );
  const id = toast.loading("Second");
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(cards().length, 2);
  toast.dismiss(id);
  await done;
  assert.equal(cards().length, 0);
  view.destroy();
});
test("StrictMode mounts once and cleans up", async () => {
  const stack = browser();
  stack.info("Hello");
  const root = createRoot(document.createElement("div"));
  await act(async () =>
    root.render(
      createElement(StrictMode, null, createElement(Toaster, { stack })),
    ),
  );
  assert.equal(cards().length, 1);
  await act(async () => root.unmount());
  assert.equal(cards().length, 0);
});
