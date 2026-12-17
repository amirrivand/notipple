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

test("direction follows each message, including in-place updates", () => {
  const toast = browser();
  const view = toast.mount();
  const id = toast("Saved", {
    description: "ذخیره شد",
    action: { label: "باز کردن", onClick() {} },
  });
  const card = cards()[0];
  assert.equal(card.dir, "auto");
  assert.equal(card.querySelector(".notipple-description").dir, "auto");
  assert.equal(card.querySelector(".notipple-action").dir, "auto");
  toast.success("PDF آماده است", { id, dir: "rtl" });
  assert.equal(card.dir, "rtl");
  toast.info("Report", { dir: "ltr" });
  assert.deepEqual(
    [...cards()].map((node) => node.dir),
    ["ltr", "rtl"],
  );
  view.destroy();
});

test("per-message auto overrides a fixed stack direction", () => {
  const toast = browser();
  const view = toast.mount(document.body, { dir: "rtl" });
  toast("گزارش");
  toast("Ready", { dir: "auto" });
  assert.deepEqual(
    [...cards()].map((node) => node.dir),
    ["auto", "rtl"],
  );
  view.destroy();
});

test("progress uses actual percentages and settles in place", () => {
  const toast = browser();
  const view = toast.mount();
  const id = toast.progress("Copy", 25);
  assert.equal(document.querySelector("circle").style.strokeDashoffset, "0.75");
  toast.progress("Copy", 110, { id });
  assert.equal(
    document.querySelector("[role=progressbar]").getAttribute("aria-valuenow"),
    "100",
  );
  toast.success("Done", { id });
  assert.equal(document.querySelector("[role=progressbar]"), null);
  view.destroy();
});

test("fetch resolves responses and rejects HTTP failures", async (t) => {
  const toast = browser();
  const view = toast.mount();
  const options = {
    loading: "Wait",
    success: (r) => String(r.status),
    error: "Failed",
  };
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("ok"),
  );
  assert.equal(await (await toast.fetch("/ok", options)).text(), "ok");
  mock.mock.mockImplementation(async () => new Response(null, { status: 404 }));
  await assert.rejects(
    toast.fetch("/missing", options),
    (e) => e.response.status === 404,
  );
  assert.equal(cards()[0].dataset.type, "error");
  view.destroy();
});

test("prompts queue, escape cancels, cleanup restores window", async () => {
  const toast = browser();
  const view = toast.mount();
  const native = window.prompt;
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  const restore = toast.installDialogs({ prompt: true });
  const text = window.prompt("Name", "Joe");
  const ok = toast.approve("Approve?");
  assert.equal(document.querySelectorAll("dialog").length, 1);
  assert.equal(document.querySelector("input").value, "Joe");
  document.querySelector("input").value = "Jane";
  document.querySelector("form").requestSubmit();
  assert.equal(await text, "Jane");
  document.querySelector("dialog").dispatchEvent(new window.Event("cancel"));
  assert.equal(await ok, false);
  const pending = toast.prompt("Title");
  const queued = toast.confirm("Sure?");
  view.destroy();
  assert.equal(await pending, null);
  assert.equal(await queued, false);
  assert.equal(window.prompt, native);
  restore();
});

test("parts, custom icons and dialogs are scoped and reset on updates", async () => {
  const toast = browser();
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  const view = toast.mount(document.body, {
    parts: {
      title: { className: "heading" },
      accept: { style: { color: "red" } },
    },
    icons: { success: () => document.createTextNode("✓") },
  });
  const id = toast.success("Saved", {
    parts: { card: { className: "special" } },
  });
  assert.equal(cards()[0].querySelector(".heading").textContent, "Saved");
  assert.equal(cards()[0].querySelector(".notipple-badge").textContent, "✓");
  toast.info("Next", { id, parts: {} });
  assert.equal(cards()[0].classList.contains("special"), false);
  const ok = toast.approve("Continue?", {
    customize: ({ accept }) => {
      accept.textContent = "Go";
    },
  });
  const button = document.querySelector("[data-notipple-part=accept]");
  assert.equal(button.textContent, "Go");
  assert.equal(button.style.color, "red");
  button.click();
  assert.equal(await ok, true);
  view.destroy();
});

test("touch distinguishes taps, scrolling, cancellation and swipes", () => {
  const toast = browser();
  const view = toast.mount();
  toast("First");
  toast("Second");
  const card = cards()[0];
  Object.defineProperty(card, "offsetWidth", { value: 320 });
  card.setPointerCapture = () => {};
  const touch = (clientX, clientY) => ({
    target: card,
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX,
    clientY,
    timeStamp: 10,
  });
  const start = touch(160, 20);
  card.onpointerdown(start);
  card.onpointerup(start);
  assert.equal(view.element.dataset.expanded, "true");
  card.onpointerdown(start);
  card.onpointermove(touch(170, 80));
  card.onpointerup(touch(170, 80));
  card.onpointerdown(start);
  card.onpointermove(touch(20, 20));
  card.onpointercancel(start);
  assert.equal(cards().length, 2);
  card.onpointerdown(start);
  card.onpointermove(touch(20, 20));
  card.onpointerup(touch(20, 20));
  assert.equal(cards().length, 1);
  view.destroy();
});

test("bound and one-off clients retain their receiver, config and result", async () => {
  const toast = browser();
  const view = toast.mount();
  const response = { data: "Ready" };
  const options = { loading: "Wait", success: (r) => r.data, error: "Failed" };
  const client = {
    calls: [],
    async request(config) {
      this.calls.push(config);
      return response;
    },
  };
  const request = toast.fetch.withClient(client);
  const config = { method: "post", data: { id: 5 } };
  assert.equal(await request("/items", options, config), response);
  assert.equal(await toast.fetch("/me", { ...options, client }), response);
  assert.deepEqual(client.calls, [
    { ...config, url: "/items" },
    { url: "/me" },
  ]);
  assert.equal(cards()[0].textContent, "Ready");
  assert.equal("url" in config, false);
  view.destroy();
});

test("client and task failures preserve the exact error and update the toast", async () => {
  const toast = browser();
  const view = toast.mount();
  const reason = new Error("interceptor");
  const fail = () => {
    throw reason;
  };
  const options = { loading: "Wait", success: "Ok", error: (e) => e.message };
  await assert.rejects(
    toast.fetch("/items", { ...options, client: { request: fail } }),
    (e) => e === reason,
  );
  assert.equal(cards()[0].dataset.type, "error");
  await assert.rejects(toast.fetch(fail, options), (e) => e === reason);
  assert.equal(cards()[0].textContent, "interceptor");
  assert.equal(await toast.fetch(async () => 42, options), 42);
  view.destroy();
});
