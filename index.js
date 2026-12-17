import { createDialogs } from "./dialogs.js";
const paths = {
  success: "M5 12l5 5L20 7",
  error: "M6 6l12 12M6 18L18 6",
  warning: "M12 5v9m0 4v.2",
  info: "M12 10v8m0-12v.2",
  loading: "M12 3a9 9 0 1 1-9 9",
};

function applyStyle(node, style = {}) {
  for (const [key, value] of Object.entries(style)) {
    if (key.startsWith("--")) node.style.setProperty(key, value);
    else node.style[key] = value;
  }
}

// Only undo properties provided by the caller. Layout styles belong to the stack.
function decorate(node, key, ...sources) {
  node.dataset.notipplePart = key;
  const classes = [],
    styles = {};
  for (const source of sources) {
    const part = source?.[key];
    if (part?.className)
      classes.push(...part.className.split(/\s+/).filter(Boolean));
    Object.assign(styles, part?.style);
  }
  node.classList.add(...classes);
  applyStyle(node, styles);
  return () => {
    node.classList.remove(...classes);
    for (const name of Object.keys(styles)) {
      if (name.startsWith("--")) node.style.removeProperty(name);
      else node.style[name] = "";
    }
  };
}

function element(tag, part, text) {
  const node = document.createElement(tag);
  node.className = "notipple-" + part;
  if (text != null) node.textContent = text;
  return node;
}

function icon(type) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", paths[type]);
  svg.append(path);
  return svg;
}

const patched = new Set();
export function createStack(defaults = {}) {
  const entries = new Map();
  let sequence = 0,
    viewport;
  function show(message, options = {}) {
    if (options.id == null) while (entries.has(sequence + 1)) sequence++;
    const id = options.id ?? ++sequence;
    if (typeof document === "undefined") return id;
    const item = {
      type: "info",
      ...entries.get(id),
      ...options,
      id,
      message,
    };
    entries.set(id, item);
    viewport?.put(item);
    return id;
  }
  for (const type of Object.keys(paths))
    show[type] = (message, options) => show(message, { ...options, type });
  show.progress = (message, percent, options) => {
    if (!Number.isFinite(percent))
      throw new TypeError("Expected a finite progress percentage");
    return show.loading(message, {
      ...options,
      percent: Math.min(100, Math.max(0, percent)),
    });
  };
  show.fetch = (input, { client, ...messages }, init) => {
    async function run() {
      if (typeof input === "function") return input();
      if (client !== undefined) {
        if (typeof input !== "string" || typeof client?.request !== "function")
          throw new TypeError(
            "Expected a URL string and a client with request(config)",
          );
        // Keep the receiver, interceptors, status policy and result intact.
        return client.request({ ...init, url: input });
      }
      const response = await fetch(input, init);
      if (!response.ok)
        throw Object.assign(new Error("HTTP " + response.status), { response });
      return response;
    }
    return show.promise(run(), messages);
  };
  show.fetch.withClient = (client) => {
    if (typeof client?.request !== "function")
      throw new TypeError("Expected client.request(config)");
    return (url, messages, config) =>
      show.fetch(url, { ...messages, client }, config);
  };

  for (const kind of ["alert", "confirm", "prompt"]) {
    show[kind] = async (message, options = {}) => {
      if (!viewport)
        throw new Error(
          "Mount the notification stack before opening a dialog.",
        );
      return viewport.dialogs.ask(kind, String(message), options);
    };
  }
  show.approve = show.confirm;
  show.installDialogs = ({
    alert = false,
    prompt = false,
    ...options
  } = {}) => {
    if (!viewport) throw new Error("Mount the stack first.");
    const owner = viewport;
    const previous = { alert: window.alert, prompt: window.prompt };
    const replacements = {
      alert: (message = "") => show.alert(message, options),
      prompt: (message = "", value = "") =>
        show.prompt(message, { ...options, defaultValue: String(value) }),
    };
    const keys = Object.keys({ alert, prompt }).filter((key) =>
      key === "alert" ? alert : prompt,
    );
    if (keys.some((key) => patched.has(key)))
      throw new Error("Dialog already replaced");
    for (const key of keys) {
      patched.add(key);
      window[key] = replacements[key];
    }
    function restore() {
      if (!owner.restores.delete(restore)) return;
      for (const key of keys) {
        if (window[key] === replacements[key]) window[key] = previous[key];
        patched.delete(key);
      }
    }
    owner.restores.add(restore);
    return restore;
  };
  show.dismiss = (id) => {
    for (const item of [...entries.values()]) {
      if (id !== undefined && id !== item.id) continue;
      entries.delete(item.id);
      viewport?.remove(item);
      item.onDismiss?.();
    }
  };
  show.promise = async (promise, { loading, success, error, ...options }) => {
    const id = show.loading(loading, options);
    const pending = entries.get(id);
    function finish(type, label, value) {
      if (pending && entries.get(id) === pending)
        show[type](typeof label === "function" ? label(value) : label, {
          id,
        });
    }
    let result;
    try {
      result = await promise;
    } catch (reason) {
      finish("error", error, reason);
      throw reason;
    }
    finish("success", success, result);
    return result;
  };
  show.mount = (parent = document.body, options = {}) => {
    if (viewport)
      throw new Error(
        "Already mounted. Use createStack() for another viewport.",
      );
    const config = {
      position: "top-center",
      dir: "auto",
      theme: "light",
      duration: 10000,
      visible: 3,
      gap: 10,
      closeLabel: "Dismiss",
      label: "Notifications",
      ...defaults,
      ...options,
    };
    const root = element("section", "stack");
    root.dataset.notippleStack = "";
    root.setAttribute("aria-label", config.label);
    root.dir =
      config.dir === "auto"
        ? document.documentElement.dir || "ltr"
        : config.dir;
    root.dataset.position = config.position;
    root.dataset.swipe = String(config.swipe !== false);
    root.dataset.theme = config.theme;
    decorate(root, "stack", config.parts);
    applyStyle(root, config.style);
    const live = element("div", "live");
    live.setAttribute("role", "status");
    live.setAttribute("aria-atomic", "true");
    root.append(live);
    parent.append(root);
    const cards = new Map();
    let hover = false,
      focus = false,
      dragging = false,
      pinned = false;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(layout);

    function layout() {
      const paused = pinned || hover || focus || dragging || document.hidden;
      const expanded = !!(config.expand || hover || focus || pinned);
      root.dataset.expanded = String(expanded);
      const direction = config.position.startsWith("top") ? 1 : -1;
      let offset = 0,
        index = 0,
        front = 0;
      // Measure all cards before changing styles to avoid repeated layout passes.
      const ordered = [...cards.values()].reverse();
      const heights = ordered.map((card) => card.content.offsetHeight);
      for (const card of ordered) {
        const { node } = card;
        const height = heights[index];
        if (index === 0) front = height;
        const folded = !expanded && index > 0;
        const hidden = folded && index >= config.visible;
        node.dataset.folded = String(folded);
        node.inert = folded;
        node.style.zIndex = cards.size - index;
        node.style.height = (folded ? front : height) + "px";
        node.style.setProperty(
          "--y",
          direction *
            (expanded ? offset : Math.min(index, config.visible) * 9) +
            "px",
        );
        node.style.setProperty(
          "--scale",
          folded ? 1 - Math.min(index, config.visible) * 0.045 : 1,
        );
        node.style.opacity = hidden ? "0" : "1";
        node.style.pointerEvents = hidden ? "none" : "auto";
        card.pause(paused || folded);
        offset += height + config.gap;
        index++;
      }
      root.style.overflowY =
        expanded && offset - config.gap > window.innerHeight - 48
          ? "auto"
          : "visible";
      root.style.height =
        (expanded
          ? Math.max(0, offset - config.gap)
          : front + 9 * Math.max(0, Math.min(index, config.visible) - 1)) +
        "px";
    }
    function put(item) {
      let card = cards.get(item.id);
      if (!card) {
        const node = element("article", "card");
        node.dataset.notippleToast = "";
        const content = element("div", "content");
        node.append(content);
        root.prepend(node);
        let timer, start, remaining;
        card = {
          node,
          content,
          pause(stop) {
            if (stop && timer !== undefined) {
              clearTimeout(timer);
              timer = undefined;
              remaining -= performance.now() - start;
            } else if (
              !stop &&
              timer === undefined &&
              Number.isFinite(remaining)
            ) {
              start = performance.now();
              timer = setTimeout(
                () => {
                  const current = entries.get(item.id);
                  entries.delete(item.id);
                  remove(current);
                  current.onAutoClose?.();
                },
                Math.max(0, remaining),
              );
            }
            node.style.setProperty("--play", stop ? "paused" : "running");
          },
          reset(ms) {
            this.pause(true);
            remaining = ms;
          },
        };
        cards.set(item.id, card);
        observer?.observe(content);
        let gesture;
        function stopDrag() {
          gesture = undefined;
          dragging = false;
          delete node.dataset.drag;
          node.style.removeProperty("--x");
        }
        card.cancelDrag = () => {
          if (gesture) stopDrag();
        };
        node.onpointerdown = (e) => {
          if (
            !e.isPrimary ||
            dragging ||
            e.button ||
            e.target.closest(
              "button,input,textarea,select,a,[contenteditable],[data-notipple-no-swipe]",
            )
          )
            return;
          gesture = {
            pointer: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            last: e.timeStamp,
            velocity: 0,
            dx: 0,
            moved: false,
          };
          node.setPointerCapture(e.pointerId);
          dragging = true;
          layout();
        };
        node.onpointermove = (e) => {
          if (gesture?.pointer !== e.pointerId) return;
          const dx = e.clientX - gesture.x,
            dy = e.clientY - gesture.y;
          if (!gesture.moved) {
            if (Math.hypot(dx, dy) < 7) return;
            if (Math.abs(dy) > Math.abs(dx) || config.swipe === false) {
              stopDrag();
              layout();
              return;
            }
            gesture.moved = true;
            node.dataset.drag = "true";
          }
          gesture.velocity =
            (dx - gesture.dx) / Math.max(1, e.timeStamp - gesture.last);
          gesture.last = e.timeStamp;
          gesture.dx = dx;
          node.style.setProperty("--x", dx + "px");
        };
        node.onpointerup = (e) => {
          if (gesture?.pointer !== e.pointerId) return;
          const { dx, velocity, last, moved, x, y } = gesture;
          const projection =
            dx + (e.timeStamp - last < 80 ? velocity * 130 : 0);
          stopDrag();
          if (
            moved &&
            Math.abs(dx) > 12 &&
            Math.abs(projection) >
              node.offsetWidth * (config.swipeThreshold ?? 0.28) &&
            dx * projection > 0
          ) {
            node.style.setProperty("--x", Math.sign(dx) * 120 + "%");
            show.dismiss(item.id);
            return;
          }
          if (
            config.tapToExpand !== false &&
            e.pointerType === "touch" &&
            cards.size > 1 &&
            !moved &&
            Math.hypot(e.clientX - x, e.clientY - y) < 7
          )
            pinned = !pinned;
          layout();
        };
        node.onpointercancel = node.onlostpointercapture = (e) => {
          if (gesture?.pointer !== e.pointerId) return;
          stopDrag();
          layout();
        };
      }
      const { node, content } = card;
      const duration =
        item.type === "loading" ? Infinity : (item.duration ?? config.duration);
      card.reset(duration);
      node.dataset.type = item.type;
      // The title determines the card layout. Isolate supporting text so it
      // cannot flip a numeric title or a title written in another script.
      const dir = item.dir ?? config.dir;
      node.dir = dir;
      card.clean?.();
      const part = (element, name) =>
        decorate(element, name, config.parts, item.parts);
      card.clean = part(node, "card");
      content.className = "notipple-content " + (item.className ?? "");
      content.removeAttribute("style");
      part(content, "content");
      applyStyle(content, item.style);
      content.replaceChildren();
      const measured = item.type === "loading" && Number.isFinite(item.percent);
      const custom = item.render ?? config.render;
      if (custom) content.append(custom(item, () => show.dismiss(item.id)));
      else {
        const badge = element("span", "badge");
        if (measured) {
          badge.textContent = Math.round(item.percent) + "%";
          badge.setAttribute("role", "progressbar");
          badge.setAttribute("aria-label", item.message);
          badge.setAttribute("aria-valuenow", String(item.percent));
        } else {
          const factory =
            item.icon !== undefined ? item.icon : config.icons?.[item.type];
          if (factory === null) badge.hidden = true;
          else badge.append(factory ? factory(item) : icon(item.type));
        }
        part(badge, "badge");
        const body = element("div", "body");
        part(body, "body");
        const title = element("div", "title", item.message);
        part(title, "title");
        body.append(title);
        if (item.description) {
          const detail = element("div", "description", item.description);
          detail.dir = dir;
          part(detail, "description");
          body.append(detail);
        }
        content.append(badge, body);
        if (item.action) {
          const action = element("button", "action", item.action.label);
          action.type = "button";
          action.dir = dir;
          action.onclick = (e) => {
            item.action.onClick(e);
            if (!e.defaultPrevented && entries.get(item.id) === item)
              show.dismiss(item.id);
          };
          part(action, "action");
          content.append(action);
        }
      }
      if (item.closeButton ?? config.closeButton ?? true) {
        const close = element("button", "close");
        close.type = "button";
        close.setAttribute("aria-label", config.closeLabel);
        close.append(config.icons?.close?.(item) ?? icon("error"));
        part(close, "close");
        close.onclick = () => show.dismiss(item.id);
        content.append(close);
      }
      if (
        (item.progress ?? config.progress ?? true) &&
        (measured || Number.isFinite(duration))
      ) {
        const bar = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "svg",
        );
        bar.classList.add("notipple-progress");
        bar.setAttribute("viewBox", "0 0 40 40");
        bar.setAttribute("aria-hidden", "true");
        const circle = document.createElementNS(bar.namespaceURI, "circle");
        for (const [key, value] of Object.entries({
          cx: 20,
          cy: 20,
          r: 18,
          pathLength: 1,
        }))
          circle.setAttribute(key, value);
        bar.append(circle);
        part(bar, "progress");
        if (measured) {
          bar.classList.add("notipple-meter");
          circle.style.strokeDashoffset = String(1 - item.percent / 100);
        } else bar.style.animationDuration = duration + "ms";
        (content.querySelector(".notipple-badge") ?? content).append(bar);
      }
      live.dir = dir;
      live.textContent = [item.message, item.description]
        .filter(Boolean)
        .join(dir === "rtl" ? "، " : ", ");
      layout();
    }
    function remove(item) {
      const card = cards.get(item.id);
      if (!card) return;
      card.cancelDrag();
      card.pause(true);
      observer?.unobserve(card.content);
      cards.delete(item.id);
      const { node } = card;
      if (node.contains(document.activeElement)) focus = false;
      node.inert = true;
      node.dataset.leaving = "true";
      node.removeAttribute("data-notipple-toast");
      node.style.pointerEvents = "none";
      node.style.opacity = "0";
      setTimeout(() => node.remove(), 300);
      if (cards.size < 2) pinned = false;
      if (!cards.size) {
        pinned = hover = focus = dragging = false;
        live.textContent = "";
      }
      layout();
    }
    root.onpointerenter = (e) => {
      if (e.pointerType === "mouse") {
        hover = true;
        layout();
      }
    };
    root.onpointerleave = () => {
      hover = false;
      layout();
    };
    root.onfocusin = () => {
      focus = true;
      layout();
    };
    root.onfocusout = (e) => {
      focus = root.contains(e.relatedTarget);
      layout();
    };
    root.onkeydown = (e) => {
      if (e.key === "Escape") {
        for (const [id, card] of cards)
          if (card.node.contains(e.target)) {
            e.stopPropagation();
            show.dismiss(id);
            break;
          }
      }
    };
    function unpin(event) {
      if (pinned && !root.contains(event.target)) {
        pinned = false;
        layout();
      }
    }
    document.addEventListener("pointerdown", unpin);
    window.addEventListener("resize", layout);
    document.addEventListener("visibilitychange", layout);
    const dialogs = createDialogs(root, config, decorate);
    viewport = { put, remove, dialogs, restores: new Set() };
    for (const item of entries.values()) put(item);
    return {
      element: root,
      destroy() {
        if (viewport?.put !== put) return;
        for (const restore of viewport.restores) restore();
        viewport = undefined;
        dialogs.destroy();
        document.removeEventListener("pointerdown", unpin);
        window.removeEventListener("resize", layout);
        observer?.disconnect();
        document.removeEventListener("visibilitychange", layout);
        for (const card of cards.values()) card.pause(true);
        root.remove();
      },
    };
  };
  return show;
}
export const toast = createStack();
