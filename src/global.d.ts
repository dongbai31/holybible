export {};

declare global {
  const BUILD_TARGET: "chromium" | "firefox" | "web";
  const DEV: boolean;
  const VERSION: string;
  const BIBLE_DATA_BASE: string;
  const chrome: any; // Chrome extension API (not used in web builds)
}
