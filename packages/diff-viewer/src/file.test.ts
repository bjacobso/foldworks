import { Schema as S } from "effect";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";
import { expect, it } from "vitest";
import { diffFile, formatUnifiedDiff } from "./file";
import { parseUnifiedDiff } from "./core";
import { view } from "./view";

it("round trips line counts, blank lines, renames and missing final newlines", () => {
  for (const oldText of ["", "a\n", "a\n\nb", "last"])
    for (const newText of ["", "a\nb\n", "a\n\nc", "last\n"]) {
      const file = diffFile({ path: "config.json", oldText, newText });
      const parsed = parseUnifiedDiff(formatUnifiedDiff(file))[0]!;
      expect(parsed).toMatchObject({
        path: file.path,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
      });
      expect(parsed.hunks.map((h) => h.lines)).toEqual(file.hunks.map((h) => h.lines));
    }
  expect(diffFile({ path: "new", oldPath: "old", oldText: "a", newText: "a" }).status).toBe(
    "renamed",
  );
});
it("merges nearby changes and bounds replacement searches", () => {
  const file = diffFile({
    path: "x",
    oldText: "a\nb\nc\nd\ne\n",
    newText: "a\nB\nc\nD\ne\n",
    context: 0,
  });
  expect(file.hunks).toHaveLength(2);
  expect(
    diffFile({ path: "x", oldText: "a\nb\n", newText: "c\nd\n", maxSearchCells: 0 }).additions,
  ).toBe(2);
});
it("renders full row slots, accessible annotations, custom tokens and semantic intraline edits in both modes", () => {
  const file = diffFile({
    path: "x.ts",
    oldText: "const a = false;\n",
    newText: "const a = true;\n",
  });
  for (const mode of ["Unified", "Split"] as const) {
    const Component = Html.component({
      name: `DiffFileView${mode}`,
      model: S.Struct({}),
      message: S.String,
    }).make({
      init: () => ({}),
      update: ($) => $.model,
      view: (h) =>
        view(
          {
            file,
            mode,
            onSelectLine: () => "select",
            lineWidgets: (ref) => (ref.side === "new" ? h.p.children("Thread") : undefined),
            annotations: [
              {
                path: "x.ts",
                side: "new",
                startLine: 1,
                endLine: 1,
                tone: "danger",
                label: "Invalid flag",
              },
            ],
            highlight: () => [{ from: 0, to: 5, kind: "keyword" }],
          },
          h,
        ),
    });
    const s = HtmlScene.start(Component, {});
    s.expect(Locator.tag("ins")).toHaveCount(1);
    s.expect(Locator.tag("del")).toHaveCount(1);
    s.expect(Locator.className("fk-diff-viewer__widget")).toHaveCount(1);
    s.expect(Locator.attr("data-annotation-tone", "danger")).toHaveCount(1);
  }
});

it("preserves header-looking source lines and binary status when serializing", () => {
  const file = diffFile({ path: "config.txt", oldText: "-- old\n", newText: "++ new\n" });
  const parsed = parseUnifiedDiff(formatUnifiedDiff(file))[0]!;
  expect(parsed.path).toBe("config.txt");
  expect(parsed.oldPath).toBe("config.txt");
  expect(parsed.hunks[0]!.lines.map((l) => l.content)).toEqual(["-- old", "++ new"]);
  expect(
    parseUnifiedDiff(formatUnifiedDiff({ ...file, status: "binary", hunks: [] }))[0]!.status,
  ).toBe("binary");
});

it("calls the highlighting hook with complete source lines for replacements", () => {
  const seen: string[] = [];
  const Component = Html.component({
    name: "DiffFileHighlightHook",
    model: S.Struct({}),
    message: S.String,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) =>
      view(
        {
          file: diffFile({
            path: "f",
            oldText: "prefix old suffix\n",
            newText: "prefix new suffix\n",
          }),
          highlight: (content) => {
            seen.push(content);
            return [{ from: 0, to: content.length, kind: "custom" }];
          },
        },
        h,
      ),
  });
  HtmlScene.start(Component, {});
  expect(seen).toEqual(["prefix old suffix", "prefix new suffix"]);
});
