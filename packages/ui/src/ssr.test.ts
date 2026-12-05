import { Effect, Schema } from "effect";
import { Component, Head } from "effect/ui";
import { Html, HtmlHead, HtmlServer } from "effect/ui/html";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_PREFERENCE_STORAGE_KEY,
  DEFAULT_THEME_STORAGE_KEY,
  THEME_BOOT_SCRIPT,
  THEME_NAMES,
  themeBootScript,
  themeHead,
} from "./ssr";

interface MockEnvOptions {
  readonly storage?: Readonly<Record<string, string>> | undefined;
  readonly storageThrows?: boolean | undefined;
  readonly systemIsDark?: boolean | undefined;
  readonly hasMatchMedia?: boolean | undefined;
  readonly initialDarkClass?: boolean | undefined;
}

const runBootScript = (script: string, options: MockEnvOptions = {}) => {
  const attributes = new Map<string, string>();
  const classes = new Set<string>(options.initialDarkClass ? ["dark"] : []);

  const mockDocument = {
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes.set(name, value);
      },
      classList: {
        toggle: (token: string, force?: boolean) => {
          const shouldAdd = force !== undefined ? force : !classes.has(token);
          if (shouldAdd) {
            classes.add(token);
            return true;
          }
          classes.delete(token);
          return false;
        },
      },
    },
  };

  const storageRecord = options.storage ?? {};
  const mockLocalStorage = {
    getItem: (key: string): string | null => {
      if (options.storageThrows) {
        throw new Error("SecurityError: storage disabled");
      }
      return Object.prototype.hasOwnProperty.call(storageRecord, key)
        ? (storageRecord[key] ?? null)
        : null;
    },
  };

  const mockMatchMedia =
    options.hasMatchMedia === false
      ? undefined
      : (query: string) => ({
          matches: query === "(prefers-color-scheme: dark)" && (options.systemIsDark ?? false),
        });

  const runner = new Function("document", "localStorage", "matchMedia", script) as (
    doc: typeof mockDocument,
    storage: typeof mockLocalStorage,
    matchMedia: typeof mockMatchMedia,
  ) => void;
  runner(mockDocument, mockLocalStorage, mockMatchMedia);

  return {
    theme: attributes.get("data-theme"),
    mode: attributes.get("data-mode"),
    preference: attributes.get("data-theme-preference"),
    isDarkClass: classes.has("dark"),
  };
};

describe("themeBootScript", () => {
  it("exports THEME_BOOT_SCRIPT matching default themeBootScript()", () => {
    expect(THEME_BOOT_SCRIPT).toBe(themeBootScript());
  });

  it("defaults to shadcn and system light when storage is empty", () => {
    const result = runBootScript(themeBootScript(), { systemIsDark: false });
    expect(result).toEqual({
      theme: "shadcn",
      mode: "light",
      preference: "system",
      isDarkClass: false,
    });
  });

  it("falls back to prefers-color-scheme: dark when preference is system", () => {
    const result = runBootScript(themeBootScript(), { systemIsDark: true });
    expect(result).toEqual({
      theme: "shadcn",
      mode: "dark",
      preference: "system",
      isDarkClass: true,
    });
  });

  it("applies stored light preference even when system is dark and clears stale dark class", () => {
    const result = runBootScript(themeBootScript(), {
      storage: {
        [DEFAULT_PREFERENCE_STORAGE_KEY]: "light",
        [DEFAULT_THEME_STORAGE_KEY]: "blueprint",
      },
      systemIsDark: true,
      initialDarkClass: true,
    });
    expect(result).toEqual({
      theme: "blueprint",
      mode: "light",
      preference: "light",
      isDarkClass: false,
    });
  });

  it("applies stored dark preference even when system is light", () => {
    const result = runBootScript(themeBootScript(), {
      storage: {
        [DEFAULT_PREFERENCE_STORAGE_KEY]: "dark",
        [DEFAULT_THEME_STORAGE_KEY]: "polaris",
      },
      systemIsDark: false,
    });
    expect(result).toEqual({
      theme: "polaris",
      mode: "dark",
      preference: "dark",
      isDarkClass: true,
    });
  });

  it("accepts PascalCase values stored by apps/demo/src/theme.ts for all 7 themes", () => {
    for (const theme of THEME_NAMES) {
      const pascal = theme.slice(0, 1).toUpperCase() + theme.slice(1);
      const result = runBootScript(themeBootScript(), {
        storage: {
          [DEFAULT_PREFERENCE_STORAGE_KEY]: "Dark",
          [DEFAULT_THEME_STORAGE_KEY]: pascal,
        },
        systemIsDark: false,
      });
      expect(result).toEqual({
        theme,
        mode: "dark",
        preference: "dark",
        isDarkClass: true,
      });
    }
  });

  it("ignores invalid stored theme and preference values", () => {
    const result = runBootScript(themeBootScript(), {
      storage: {
        [DEFAULT_PREFERENCE_STORAGE_KEY]: "midnight",
        [DEFAULT_THEME_STORAGE_KEY]: "nonexistent-theme",
      },
      systemIsDark: true,
    });
    expect(result).toEqual({
      theme: "shadcn",
      mode: "dark",
      preference: "system",
      isDarkClass: true,
    });
  });

  it("recovers safely when localStorage throws or matchMedia is unavailable", () => {
    const result = runBootScript(themeBootScript(), {
      storageThrows: true,
      hasMatchMedia: false,
    });
    expect(result).toEqual({
      theme: "shadcn",
      mode: "light",
      preference: "system",
      isDarkClass: false,
    });
  });

  it("supports custom storage keys, defaults, and theme allowlists", () => {
    const script = themeBootScript({
      themeStorageKey: "app-theme",
      preferenceStorageKey: "app-mode",
      defaultTheme: "office",
      defaultPreference: "dark",
      themes: ["office", "fluent2"],
    });

    const fallback = runBootScript(script, {
      storage: { "app-theme": "shadcn" },
      systemIsDark: false,
    });
    expect(fallback).toEqual({
      theme: "office",
      mode: "dark",
      preference: "dark",
      isDarkClass: true,
    });

    const selected = runBootScript(script, {
      storage: { "app-theme": "fluent2", "app-mode": "light" },
      systemIsDark: true,
    });
    expect(selected).toEqual({
      theme: "fluent2",
      mode: "light",
      preference: "light",
      isDarkClass: false,
    });
  });

  it("escapes < in interpolated options so inline script tags cannot be broken", () => {
    const script = themeBootScript({
      themeStorageKey: "</script><script>alert(1)</script>",
    });
    expect(script).not.toContain("</script>");
    expect(script).toContain("\\u003c/script>");
  });
});

describe("themeHead", () => {
  it("returns an empty array when called with no options", () => {
    expect(themeHead()).toEqual([]);
  });

  it("renders title, lang, dir, description, theme data attributes, dark class, and stylesheets with HtmlServer.renderToHtml", () =>
    Effect.gen(function* () {
      const Page = Html.component({
        name: "SsrThemeDarkPage",
        model: Schema.Struct({}),
        message: Schema.Never,
      }).make({
        init: () => ({}),
        update: ($) => $.model,
        head: () =>
          themeHead({
            title: "Workbench · Foldworks",
            lang: "en",
            dir: "ltr",
            description: "Themeable SSR workbench",
            theme: "blueprint",
            mode: "dark",
            preference: "dark",
            stylesheets: ["/assets/base.css", "/assets/themes/blueprint.css"],
            meta: [{ property: "og:title", content: "Workbench" }],
            links: [{ rel: "canonical", href: "https://foldworks.dev/workbench" }],
            extra: [HtmlHead.bodyData("data-shell", "workbench")],
          }),
        view: (h) => h.main("Hello SSR"),
      });

      const rendered = yield* HtmlServer.renderToHtml(Page, {});

      expect(rendered.html).toContain("Hello SSR");
      expect(rendered.head).toContain("<title data-eui>Workbench · Foldworks</title>");
      expect(rendered.head).toContain('name="description"');
      expect(rendered.head).toContain('content="Themeable SSR workbench"');
      expect(rendered.head).toContain('rel="stylesheet"');
      expect(rendered.head).toContain('href="/assets/base.css"');
      expect(rendered.head).toContain('href="/assets/themes/blueprint.css"');
      expect(rendered.head).toContain('property="og:title"');
      expect(rendered.head).toContain('rel="canonical"');
      expect(rendered.htmlAttributes).toContain('lang="en"');
      expect(rendered.htmlAttributes).toContain('dir="ltr"');
      expect(rendered.htmlAttributes).toContain('class="dark"');
      expect(rendered.htmlAttributes).toContain('data-theme="blueprint"');
      expect(rendered.htmlAttributes).toContain('data-mode="dark"');
      expect(rendered.htmlAttributes).toContain('data-theme-preference="dark"');
      expect(rendered.bodyAttributes).toContain('data-shell="workbench"');
    }).pipe(Effect.runPromise));

  it("omits dark class in light mode and supports titleTemplate with descendant components", () =>
    Effect.gen(function* () {
      const Child = Html.component({
        name: "SsrThemeChild",
        model: Schema.Struct({}),
        message: Schema.Never,
      }).make({
        init: () => ({}),
        update: ($) => $.model,
        head: () => [Head.title("Inspector")],
        view: (h) => h.p("Details"),
      });

      const Layout = Html.component({
        name: "SsrThemeLayout",
        model: Schema.Struct({}),
        message: Schema.Never,
        children: () => ({ content: Component.child(Child) }),
      }).make({
        init: () => ({}),
        update: ($) => $.model,
        head: () =>
          themeHead({
            titleTemplate: (title) => `${title} · Foldworks`,
            lang: "en",
            theme: "shadcn",
            mode: "light",
            preference: "system",
          }),
        view: (h) => h.div(h.children.content()),
      });

      const rendered = yield* HtmlServer.renderToHtml(Layout, {});

      expect(rendered.head).toContain("<title data-eui>Inspector · Foldworks</title>");
      expect(rendered.htmlAttributes).toContain('data-theme="shadcn"');
      expect(rendered.htmlAttributes).toContain('data-mode="light"');
      expect(rendered.htmlAttributes).toContain('data-theme-preference="system"');
      expect(rendered.htmlAttributes).not.toContain('class="dark"');
    }).pipe(Effect.runPromise));
});
