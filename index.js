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
      dir: document.documentElement.dir || "ltr",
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
    root.dir = config.dir;
    root.dataset.position = config.position;
    root.dataset.theme = config.theme;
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
        let x, delta, lastMove, velocity;
        node.onpointerdown = (e) => {
          if (!e.isPrimary || e.button || e.target.closest("button")) return;

          x = e.clientX;
          lastMove = e.timeStamp;
          velocity = 0;
          delta = 0;
          node.setPointerCapture(e.pointerId);
          dragging = true;
          layout();
        };
        node.onpointermove = (e) => {
          if (x === undefined || !e.isPrimary) return;
          const distance = e.clientX - x;
          velocity = (distance - delta) / Math.max(1, e.timeStamp - lastMove);
          lastMove = e.timeStamp;
          delta = distance;
          if (config.swipe === false) return;
          node.dataset.drag = "true";
          node.style.setProperty("--x", delta + "px");
        };
        node.onlostpointercapture = (e) => {
          if (x === undefined) return;
          x = undefined;
          dragging = false;
          delete node.dataset.drag;
          const momentum = e.timeStamp - lastMove < 80 ? velocity * 130 : 0;
          if (
            config.swipe !== false &&
            Math.abs(delta) > 10 &&
            Math.abs(delta + momentum) > node.offsetWidth * 0.28 &&
            delta * (delta + momentum) > 0
          ) {
            node.style.setProperty("--x", Math.sign(delta) * 120 + "%");
            show.dismiss(item.id);
          } else {
            node.style.removeProperty("--x");
            if (
              e.pointerType === "touch" &&
              cards.size > 1 &&
              Math.abs(delta) < 5
            )
              pinned = !pinned;
            layout();
          }
        };
        node.onpointercancel = () => {
          delta = 0;
          x = undefined;
          dragging = false;
          delete node.dataset.drag;
          node.style.removeProperty("--x");
          layout();
        };
      }
      const { node, content } = card;
      const duration =
        item.type === "loading" ? Infinity : (item.duration ?? config.duration);
      card.reset(duration);
      node.dataset.type = item.type;
      content.className = "notipple-content " + (item.className ?? "");
      content.removeAttribute("style");
      applyStyle(content, item.style);
      content.replaceChildren();
      const custom = item.render ?? config.render;
      if (custom) content.append(custom(item, () => show.dismiss(item.id)));
      else {
        const badge = element("span", "badge");
        badge.append(icon(item.type));
        const body = element("div", "body");
        body.append(element("div", "title", item.message));
        if (item.description)
          body.append(element("div", "description", item.description));
        content.append(badge, body);
        if (item.action) {
          const action = element("button", "action", item.action.label);
          action.type = "button";
          action.onclick = (e) => {
            item.action.onClick(e);
            if (!e.defaultPrevented && entries.get(item.id) === item)
              show.dismiss(item.id);
          };
          content.append(action);
        }
      }
      if (item.closeButton ?? config.closeButton ?? true) {
        const close = element("button", "close");
        close.type = "button";
        close.setAttribute("aria-label", config.closeLabel);
        close.append(icon("error"));
        close.onclick = () => show.dismiss(item.id);
        content.append(close);
      }
      if (
        (item.progress ?? config.progress ?? true) &&
        Number.isFinite(duration)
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
        bar.style.animationDuration = duration + "ms";
        (content.querySelector(".notipple-badge") ?? content).append(bar);
      }
      live.textContent = [item.message, item.description]
        .filter(Boolean)
        .join(config.dir === "rtl" ? "، " : ", ");
      layout();
    }
    function remove(item) {
      const card = cards.get(item.id);
      if (!card) return;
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
    viewport = { put, remove };
    for (const item of entries.values()) put(item);
    return {
      element: root,
      destroy() {
        if (viewport?.put !== put) return;
        viewport = undefined;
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
