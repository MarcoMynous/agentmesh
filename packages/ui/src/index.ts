import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Shared className merge helper (shadcn/ui standard).
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export type SemanticTone = "success" | "established" | "neutral" | "warning" | "danger";

export const SEMANTIC_BADGE_CLASSES: Record<SemanticTone, string> = {
  success:
    "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container",
  established:
    "bg-light-established-container dark:bg-dark-established-container text-light-on-established-container dark:text-dark-on-established-container",
  neutral:
    "bg-light-neutral-container dark:bg-dark-neutral-container text-light-on-neutral-container dark:text-dark-on-neutral-container",
  warning:
    "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container",
  danger:
    "bg-light-danger-container dark:bg-dark-danger-container text-light-on-danger-container dark:text-dark-on-danger-container",
};

export const DESIGN_TOKENS = {
  light: {
    canvas: "#F6F7F9",
    surface: "#FFFFFF",
    surfaceSecondary: "#F0F1F3",
    border: "#E4E7EB",
    primaryText: "#18181B",
    secondaryText: "#64748B",
    brandAccent: "#4F46E5",
  },
  dark: {
    canvas: "#111214",
    surface: "#1A1C20",
    surfaceElevated: "#25272D",
    border: "#303238",
    primaryText: "#F4F4F5",
    secondaryText: "#9CA3AF",
    brandAccent: "#818CF8",
  },
} as const;
