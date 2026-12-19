/**
 * The lighter look for a computer that cannot keep up (owner, 2026-12-19:
 * "whoever lags gets a version that does not eat the machine, switched by
 * itself"). Set by `LiteWatch` and kept as a cookie, so the server renders the
 * next page light from its first paint. It lasts a week; after that the
 * computer is measured again, so one that got a new graphics driver gets the
 * full look back.
 */
export const LITE_COOKIE = "1moby-lite2";
/** The first name, set too easily on computers that were not slow (owner,
 *  2026-12-20); it is no longer read and `LiteWatch` clears it. */
export const OLD_LITE_COOKIE = "1moby-lite";
export const LITE_DAYS = 7;
