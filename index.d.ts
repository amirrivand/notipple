export type Id = string | number;
type Type = "info" | "success" | "warning" | "error" | "loading";
type Style = Partial<CSSStyleDeclaration> & Record<`--${string}`, string>;
interface Shared {
	duration?: number;
	progress?: boolean;
	closeButton?: boolean;
	style?: Style;
	render?: (item: NotificationItem, dismiss: () => void) => Node;
}
export interface NotificationOptions extends Shared {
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
	position?: `${"top" | "bottom"}-${"left" | "center" | "right"}`;
	dir?: "rtl" | "ltr";
	theme?: "light" | "dark";
	visible?: number;
	gap?: number;
	expand?: boolean;
	swipe?: boolean;
	label?: string;
	closeLabel?: string;
}
type Show = (message: string, options?: NotificationOptions) => Id;
export type Stack = Show &
	Record<Type, Show> & {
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
