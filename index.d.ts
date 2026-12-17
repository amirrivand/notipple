export type Id = string | number;
type Type = "info" | "success" | "warning" | "error" | "loading";
type Style = Partial<CSSStyleDeclaration> & Record<`--${string}`, string>;
export type Part =
  | "stack"
  | "card"
  | "content"
  | "badge"
  | "body"
  | "title"
  | "description"
  | "action"
  | "close"
  | "progress"
  | "dialog"
  | "form"
  | "dialogTitle"
  | "dialogDescription"
  | "input"
  | "controls"
  | "accept"
  | "cancel";
export type Parts = Partial<
  Record<Part, { className?: string; style?: Style }>
>;
export type IconFactory = (item: NotificationItem) => Node;
interface Shared {
  parts?: Parts;
  dir?: "auto" | "rtl" | "ltr";
  duration?: number;
  progress?: boolean;
  closeButton?: boolean;
  style?: Style;
  render?: (item: NotificationItem, dismiss: () => void) => Node;
}
export interface NotificationOptions extends Shared {
  icon?: IconFactory | null;
  id?: Id;
  type?: Type;
  description?: string;
  action?: { label: string; onClick: (event: MouseEvent) => void };
  onDismiss?: () => void;
  onAutoClose?: () => void;
  className?: string;
}
export type NotificationItem = NotificationOptions & {
  message: string;
  id: Id;
  type: Type;
};
export interface StackOptions extends Shared {
  icons?: Partial<Record<Type, IconFactory | null>> & { close?: IconFactory };
  dialog?: DialogOptions;
  position?: `${"top" | "bottom"}-${"left" | "center" | "right"}`;

  theme?: "light" | "dark";
  visible?: number;
  gap?: number;
  expand?: boolean;
  swipe?: boolean;
  swipeThreshold?: number;
  tapToExpand?: boolean;
  label?: string;
  closeLabel?: string;
}
type Show = (message: string, options?: NotificationOptions) => Id;
export interface DialogOptions {
  parts?: Parts;
  customize?: (elements: {
    kind: "alert" | "confirm" | "prompt";
    dialog: HTMLDialogElement;
    form: HTMLFormElement;
    dialogTitle: HTMLElement;
    dialogDescription: HTMLParagraphElement;
    input: HTMLInputElement;
    controls: HTMLElement;
    accept: HTMLButtonElement;
    cancel: HTMLButtonElement;
  }) => void;
  dir?: "auto" | "ltr" | "rtl";
  description?: string;
  acceptLabel?: string;
  cancelLabel?: string;
}
export interface PromptOptions extends DialogOptions {
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
}
export type Stack = Show &
  Record<Type, Show> & {
    alert(message: string, options?: DialogOptions): Promise<void>;
    prompt(message: string, options?: PromptOptions): Promise<string | null>;
    confirm(message: string, options?: DialogOptions): Promise<boolean>;
    approve(message: string, options?: DialogOptions): Promise<boolean>;
    installDialogs(
      options: DialogOptions & { alert?: boolean; prompt?: boolean },
    ): () => void;
    progress(
      message: string,
      percent: number,
      options?: NotificationOptions,
    ): Id;
    fetch(
      input: RequestInfo | URL,
      options: NotificationOptions & {
        loading: string;
        success: string | ((response: Response) => string);
        error: string | ((reason: unknown) => string);
      },
      init?: RequestInit,
    ): Promise<Response>;
    dismiss(id?: Id): void;
    promise<T>(
      task: Promise<T>,
      options: NotificationOptions & {
        loading: string;
        success: string | ((value: T) => string);
        error: string | ((reason: unknown) => string);
      },
    ): Promise<T>;
    mount(
      parent?: HTMLElement,
      options?: StackOptions,
    ): { element: HTMLElement; destroy: () => void };
  };
export function createStack(defaults?: StackOptions): Stack;
export const toast: Stack;
