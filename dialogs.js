// One modal at a time per viewport. Native <dialog> owns focus and Escape.
export function createDialogs(root, config, decorate) {
  const queue = [];
  let active;
  function next() {
    if (active || !queue.length) return;
    const job = queue.shift();
    const { kind, message } = job;
    const options = { ...config.dialog, ...job.options };
    const dialog = document.createElement("dialog");
    const form = document.createElement("form");
    const detail = document.createElement("p");
    const title = document.createElement("strong");
    const input = document.createElement("input");
    const controls = document.createElement("footer");
    const accept = document.createElement("button");
    const cancel = document.createElement("button");
    dialog.dataset.kind = kind;
    dialog.className = "notipple-dialog";
    dialog.dir = options.dir ?? config.dir;
    dialog.setAttribute("aria-label", message || config.label);
    title.textContent = message;
    form.append(title);
    if (options.description) {
      detail.dir = dialog.dir;
      detail.textContent = options.description;
      form.append(detail);
    }
    if (kind === "prompt") {
      input.dir = "auto";
      input.autofocus = true;
      input.value = options.defaultValue ?? "";
      input.placeholder = options.placeholder ?? "";
      input.required = !!options.required;
      input.setAttribute("aria-label", message || config.label);
      form.append(input);
    }
    if (kind !== "alert") {
      cancel.type = "button";
      cancel.textContent = options.cancelLabel ?? "Cancel";
      cancel.autofocus = kind === "confirm";
      cancel.onclick = () => finish(false);
      controls.append(cancel);
    }
    accept.textContent =
      options.acceptLabel ?? (kind === "confirm" ? "Approve" : "OK");
    accept.type = "submit";
    controls.append(accept);
    form.append(controls);
    dialog.append(form);
    root.append(dialog);
    active = finish;
    function finish(approved) {
      if (active !== finish) return;
      dialog.onclose = null;
      if (dialog.open) dialog.close();
      dialog.remove();
      active = undefined;
      job.resolve(
        approved
          ? kind === "prompt"
            ? input.value
            : kind === "confirm"
              ? true
              : undefined
          : job.cancelled,
      );
      next();
    }
    form.onsubmit = (event) => {
      event.preventDefault();
      finish(true);
    };
    dialog.onclose = () => finish(false);
    dialog.oncancel = (event) => {
      event.preventDefault();
      finish(false);
    };
    try {
      const elements = {
        dialog,
        form,
        dialogTitle: title,
        dialogDescription: detail,
        input,
        controls,
        accept,
        cancel,
      };
      for (const [key, node] of Object.entries(elements))
        decorate(
          node,
          key,
          config.parts,
          config.dialog?.parts,
          job.options.parts,
        );
      options.customize?.({ kind, ...elements });
      dialog.showModal();
      if (kind === "prompt") input.select();
    } catch (error) {
      dialog.remove();
      active = undefined;
      job.reject(error);
      next();
    }
  }
  return {
    ask(kind, message, options) {
      return new Promise((resolve, reject) => {
        const cancelled =
          kind === "prompt" ? null : kind === "confirm" ? false : undefined;
        queue.push({ kind, message, options, resolve, reject, cancelled });
        next();
      });
    },
    destroy() {
      for (const job of queue.splice(0)) job.resolve(job.cancelled);
      active?.(false);
    },
  };
}
