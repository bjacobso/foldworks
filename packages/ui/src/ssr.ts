import { Head } from "effect/ui";
import { HtmlHead } from "effect/ui/html";

/** Built-in Foldworks color theme names in canonical lowercase form. */
export const THEME_NAMES = [
  "shadcn",
  "blueprint",
  "office",
  "fluent2",
  "google",
  "apple",
  "polaris",
] as const;

export type ThemeName = (typeof THEME_NAMES)[number];

/** Supported light/dark theme preferences in canonical lowercase form. */
export const THEME_PREFERENCES = ["system", "light", "dark"] as const;

export type ThemePreference = (typeof THEME_PREFERENCES)[number];

/** Resolved light/dark mode applied to `document.documentElement`. */
export type ThemeMode = "light" | "dark";

export const DEFAULT_PREFERENCE_STORAGE_KEY = "foldworks-demo-theme";
export const DEFAULT_THEME_STORAGE_KEY = "foldworks-demo-color-theme";
export const DEFAULT_THEME_NAME: ThemeName = "shadcn";
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";

export interface ThemeBootScriptOptions {
  /** `localStorage` key for the color theme name (default: `"foldworks-demo-color-theme"`). */
  readonly themeStorageKey?: string | undefined;
  /** `localStorage` key for the light/dark/system preference (default: `"foldworks-demo-theme"`). */
  readonly preferenceStorageKey?: string | undefined;
  /** Fallback color theme name when storage is empty or invalid (default: `"shadcn"`). */
  readonly defaultTheme?: ThemeName | undefined;
  /** Fallback preference when storage is empty or invalid (default: `"system"`). */
  readonly defaultPreference?: ThemePreference | undefined;
  /** Allowed theme names (default: all 7 built-in Foldworks themes). */
  readonly themes?: ReadonlyArray<string> | undefined;
}

const escapeForInlineScript = (value: unknown): string =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

/**
 * Returns a tiny, safe inline `<script>` body that runs in `<head>` before
 * first paint to prevent a flash of unstyled/wrong-theme content (FOUC).
 *
 * It reads the stored color theme name and light/dark/system preference from
 * `localStorage` (case-insensitively), falls back to
 * `(prefers-color-scheme: dark)` when preference is `"system"`, and sets
 * `data-theme`, `data-mode`, `data-theme-preference`, and `class="dark"` on
 * `document.documentElement`.
 */
export const themeBootScript = (options: ThemeBootScriptOptions = {}): string => {
  const themeStorageKey = options.themeStorageKey ?? DEFAULT_THEME_STORAGE_KEY;
  const preferenceStorageKey = options.preferenceStorageKey ?? DEFAULT_PREFERENCE_STORAGE_KEY;
  const rawThemes = options.themes ?? THEME_NAMES;
  const allowedThemes = Array.from(new Set(rawThemes.map((name) => name.toLowerCase())));
  const defaultTheme = (options.defaultTheme ?? DEFAULT_THEME_NAME).toLowerCase();
  const rawDefaultPref = (options.defaultPreference ?? DEFAULT_THEME_PREFERENCE).toLowerCase();
  const defaultPreference: ThemePreference =
    rawDefaultPref === "light" || rawDefaultPref === "dark" || rawDefaultPref === "system"
      ? rawDefaultPref
      : DEFAULT_THEME_PREFERENCE;

  const t = escapeForInlineScript(defaultTheme);
  const p = escapeForInlineScript(defaultPreference);
  const a = escapeForInlineScript(allowedThemes);
  const pk = escapeForInlineScript(preferenceStorageKey);
  const tk = escapeForInlineScript(themeStorageKey);

  return `(function(){var t=${t},p=${p},a=${a};try{var s=localStorage.getItem(${pk}),c=localStorage.getItem(${tk});if(s){s=s.toLowerCase();if(s==="light"||s==="dark"||s==="system")p=s;}if(c){c=c.toLowerCase();if(a.indexOf(c)!==-1)t=c;}}catch(e){}var m=typeof matchMedia==="function"&&matchMedia("(prefers-color-scheme: dark)").matches,d=p==="dark"||(p==="system"&&m),r=document.documentElement;r.setAttribute("data-theme",t);r.setAttribute("data-mode",d?"dark":"light");r.setAttribute("data-theme-preference",p);if(r.classList)r.classList.toggle("dark",d);})();`;
};

/** Default zero-FOUC theme boot script using Foldworks' default keys and themes. */
export const THEME_BOOT_SCRIPT: string = themeBootScript();

export type ThemeHeadMetaOption =
  | { readonly name: string; readonly content: string; readonly key?: string | undefined }
  | { readonly property: string; readonly content: string; readonly key?: string | undefined };

export type ThemeHeadLinkOption = HtmlHead.LinkAttributes & {
  readonly key?: string | undefined;
};

export interface ThemeHeadOptions {
  /** Document `<title>` text. */
  readonly title?: string | undefined;
  /** Title template wrapping descendant titles, e.g. `(t) => \`\${t} · Foldworks\``. */
  readonly titleTemplate?: ((title: string) => string) | undefined;
  /** `<meta name="description" content="...">`. */
  readonly description?: string | undefined;
  /** `<html lang="...">` attribute (e.g. `"en"`). */
  readonly lang?: string | undefined;
  /** `<html dir="...">` attribute (`"ltr" | "rtl"`). */
  readonly dir?: "ltr" | "rtl" | undefined;
  /** Initial `data-theme` attribute on `<html>`. */
  readonly theme?: ThemeName | undefined;
  /** Initial `data-mode` attribute on `<html>`. Also adds `"dark"` class when `"dark"`. */
  readonly mode?: ThemeMode | undefined;
  /** Initial `data-theme-preference` attribute on `<html>`. */
  readonly preference?: ThemePreference | undefined;
  /** Stylesheet URLs to emit as `<link rel="stylesheet" href="...">`. */
  readonly stylesheets?: ReadonlyArray<string> | undefined;
  /** Additional `<meta>` entries to include. */
  readonly meta?: ReadonlyArray<ThemeHeadMetaOption> | undefined;
  /** Additional `<link>` entries to include. */
  readonly links?: ReadonlyArray<ThemeHeadLinkOption> | undefined;
  /** Additional `HtmlHead.Entry` items to append. */
  readonly extra?: ReadonlyArray<HtmlHead.Entry> | undefined;
}

/**
 * Builds SSR-friendly `effect/ui` `Head` and `effect/ui/html` `HtmlHead` entries
 * for `Html.component` `head()` hooks.
 */
export const themeHead = (options: ThemeHeadOptions = {}): ReadonlyArray<HtmlHead.Entry> => {
  const entries: Array<HtmlHead.Entry> = [];

  if (options.title !== undefined) {
    entries.push(Head.title(options.title));
  }
  if (options.titleTemplate !== undefined) {
    entries.push(Head.titleTemplate(options.titleTemplate));
  }
  if (options.lang !== undefined) {
    entries.push(HtmlHead.lang(options.lang));
  }
  if (options.dir !== undefined) {
    entries.push(HtmlHead.dir(options.dir));
  }
  if (options.description !== undefined) {
    entries.push(HtmlHead.meta({ name: "description", content: options.description }));
  }
  if (options.theme !== undefined) {
    entries.push(HtmlHead.htmlData("data-theme", options.theme));
  }
  if (options.mode !== undefined) {
    entries.push(HtmlHead.htmlData("data-mode", options.mode));
    if (options.mode === "dark") {
      entries.push(HtmlHead.htmlClass("dark"));
    }
  }
  if (options.preference !== undefined) {
    entries.push(HtmlHead.htmlData("data-theme-preference", options.preference));
  }
  if (options.stylesheets !== undefined) {
    for (const href of options.stylesheets) {
      entries.push(HtmlHead.link({ rel: "stylesheet", href }));
    }
  }
  if (options.meta !== undefined) {
    for (const metaEntry of options.meta) {
      entries.push(HtmlHead.meta(metaEntry));
    }
  }
  if (options.links !== undefined) {
    for (const linkEntry of options.links) {
      entries.push(HtmlHead.link(linkEntry));
    }
  }
  if (options.extra !== undefined) {
    entries.push(...options.extra);
  }

  return entries;
};
