/**
 * Light or dark (owner, 2026-12-18), remembered as a cookie so the server
 * renders the first page in it and nothing flashes. A plain module for the
 * same reason as `lang-cookie.ts`.
 */
export const THEME_COOKIE = "1moby-theme";
export type Theme = "light" | "dark";
