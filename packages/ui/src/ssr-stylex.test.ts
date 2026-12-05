import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const packageRoot = resolve(import.meta.dirname, "..");
const distIndexPath = resolve(packageRoot, "dist", "index.js");
const distStylesPath = resolve(packageRoot, "dist", "styles.css");

const extractClassTokens = (html: string): Array<string> => {
  const tokens = new Set<string>();
  for (const match of html.matchAll(/\bclass="([^"]+)"/g)) {
    for (const token of match[1]!.split(/\s+/)) {
      if (token !== "") tokens.add(token);
    }
  }
  return [...tokens];
};

describe("@foldworks/ui pre-compiled StyleX SSR", () => {
  it("contains no uncompiled StyleX compiler calls in dist/index.js", async () => {
    const bundle = await readFile(distIndexPath, "utf8");

    expect(bundle).not.toMatch(
      /\bstylex\d*\.(?:create|defineConsts|defineVars|defineMarker|keyframes)\(/,
    );
  });

  it("emits dist/styles.css with foldworks-reset declared before StyleX priority layers", async () => {
    const css = await readFile(distStylesPath, "utf8");

    expect(css.length).toBeGreaterThan(1000);
    expect(css).toMatch(/^@layer foldworks-reset, priority1\b/);
    expect(css).toMatch(/@layer priority\d+\{/);
    // Every defineConsts reference must be resolved to its literal CSS value.
    expect(css).not.toMatch(/var\(--x[a-z0-9]+\)/);
  });

  it("renders dist/ components with HtmlServer.renderToHtml in plain Node without foldworksStylexTest()", async () => {
    const script = `
      import { Effect, Schema } from "effect";
      import { Html, HtmlServer } from "effect/ui/html";
      import { Badge, Button, Card, Input, Tooltip, colors, space } from ${JSON.stringify(distIndexPath)};

      const customOverride = { $$css: true, marginInline: "x-consumer-override" };

      const App = Html.component({
        name: "PlainNodeSsrTest",
        model: Schema.Struct({}),
        message: Schema.Never,
      }).make({
        init: () => ({}),
        update: () => ({}),
        view: (h) =>
          h.main.children(
            Button.view(h, { label: "Save", variant: "primary", sx: customOverride }),
            Badge.view(h, { label: "Live", tone: "success" }),
            Card.view(h, { title: "Summary", children: ["Zero-config SSR"] }),
            Input.view(h, { value: "hello", placeholder: "Type here" }),
            Tooltip.view(h, { mode: "stateless", trigger: ["Details"], label: "More info" }),
          ),
      });

      const { html } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
      process.stdout.write(JSON.stringify({
        html,
        foreground: colors.foreground,
        spaceSm: space.sm,
      }));
    `;

    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: packageRoot,
      encoding: "utf8",
    });

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);

    const payload = JSON.parse(result.stdout) as {
      readonly html: string;
      readonly foreground: string;
      readonly spaceSm: string;
    };

    expect(payload.foreground).toBe("var(--foreground)");
    expect(payload.spaceSm).toBe("8px");
    expect(payload.html).toContain("<button");
    expect(payload.html).toContain("Save");
    expect(payload.html).toContain("Zero-config SSR");
    expect(payload.html).toContain("x-consumer-override");

    const css = await readFile(distStylesPath, "utf8");
    const renderedClasses = extractClassTokens(payload.html);
    const compiledStylexClasses = renderedClasses.filter(
      (token) => /^x[a-z0-9]{4,}$/.test(token) && token !== "x-consumer-override",
    );

    expect(compiledStylexClasses.length).toBeGreaterThan(10);

    for (const className of compiledStylexClasses) {
      expect(css, `dist/styles.css should define .${className}`).toContain(`.${className}`);
    }
  });

  it("renders Button type/busy, undefined-safe attrs, and Stateful island placeholders via SSR", async () => {
    const script = `
      import { DateTime, Effect, Schema } from "effect";
      import { Html, HtmlServer } from "effect/ui/html";
      import { Button, Stateful } from ${JSON.stringify(distIndexPath)};

      const today = DateTime.makeUnsafe("2026-12-05T00:00:00Z");

      const App = Html.component({
        name: "DatastarIslandSsrTest",
        model: Schema.Struct({}),
        message: Schema.Never,
      }).make({
        init: () => ({}),
        update: () => ({}),
        view: (h) =>
          h.section.children(
            Button.view(h, {
              label: "Create",
              type: "submit",
              busy: true,
              attrs: {
                id: "create-btn",
                "data-on:click": "@post('/items')",
                "data-omitted": undefined,
              },
            }),
            Stateful.Dialog.view(h, {
              open: true,
              keepMounted: true,
              labelledBy: "island-dialog-title",
              content: (_parts, ch) => [
                ch.h2.attr("id", "island-dialog-title").children("Server Heading"),
                ch.p.children("Server body"),
              ],
            }),
            Stateful.Select.view(h, {
              open: false,
              ariaLabel: "Team",
              value: "core",
              options: [
                { value: "core", label: "Core" },
                { value: "infra", label: "Infra" },
              ],
            }),
            Stateful.Combobox.view(h, {
              open: false,
              ariaLabel: "Tags",
              multiple: true,
              query: "",
              value: ["ui"],
              options: [
                { value: "ui", label: "UI" },
                { value: "ssr", label: "SSR" },
              ],
            }),
            Stateful.DatePicker.view(h, {
              open: false,
              label: "Due date",
              value: today,
              month: today,
              today,
            }),
          ),
      });

      const { html } = await Effect.runPromise(HtmlServer.renderToHtml(App, {}));
      process.stdout.write(JSON.stringify({ html }));
    `;

    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      cwd: packageRoot,
      encoding: "utf8",
    });

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);

    const { html } = JSON.parse(result.stdout) as { readonly html: string };

    // Button type, busy, and undefined-safe attrs
    expect(html).toContain('id="create-btn"');
    expect(html).toContain('type="submit"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("data-busy");
    expect(html).toContain(`data-on:click="@post('/items')"`);
    expect(html).not.toContain("data-omitted");

    // Dialog without title using labelledBy (and no empty dialog <header>)
    expect(html).toContain('aria-labelledby="island-dialog-title"');
    expect(html).toContain("Server Heading");
    const dialogSegment = html.slice(
      html.indexOf('aria-labelledby="island-dialog-title"'),
      html.indexOf("Server body"),
    );
    expect(dialogSegment).not.toContain("<header");

    // Stateful Select, Combobox, DatePicker SSR placeholders
    expect(html).toContain('aria-label="Team"');
    expect(html).toContain("Core");
    expect(html).toContain('aria-label="Tags"');
    expect(html).toContain("Due date");
  });
});
