import { Eye } from "@lucide/icons";
import { View } from "effect/ui";
import { describe, expect, it } from "vitest";

import { Badge, Card, CodeBlock, DescriptionList, Legend, Progress, Stat, Tag } from "./index";
import { attr, classes, findAll, render, text } from "./view.test.helpers";

describe("Badge", () => {
  it("keeps the subtle neutral default", () => {
    expect(
      classes(
        render((h) => Badge.view(h, { label: "Draft" })),
        "span",
      ),
    ).toEqual(["base", "neutral"]);
  });

  it("supports outline, monospace, and the accent and muted tones", () => {
    const outline = render((h) =>
      Badge.view(h, { label: "Hidden", tone: "muted", variant: "outline" }),
    );
    const code = render((h) => Badge.view(h, { label: "I-9", tone: "accent", mono: true }));

    expect(classes(outline, "span")).toEqual(["base", "muted", "outline", "outlineMuted"]);
    expect(classes(code, "span")).toEqual(["base", "accent", "mono"]);
  });
});

describe("Tag", () => {
  it("shares Badge tones and a monospace option", () => {
    const html = render((h) => Tag.view(h, { label: "text", tone: "warning", mono: true }));

    expect(classes(html, "span")).toEqual(expect.arrayContaining(["tag", "tagWarning", "tagMono"]));
    expect(
      classes(
        render((h) => Tag.view(h, { label: "Plain" })),
        "span",
      ),
    ).toEqual(["tag"]);
  });
});

describe("Progress", () => {
  it("renders the original single-element meter without a caption", () => {
    const html = render((h) => Progress.view(h, { value: 42, ariaLabel: "Upload" }));

    expect(attr(html, "div", "role")).toBe("progressbar");
    expect(classes(html, '[role="progressbar"]')).toEqual(["progress"]);
    expect(findAll(html, "div")).toHaveLength(2);
  });

  it("adds size, tone, and an announced caption", () => {
    const html = render((h) =>
      Progress.view(h, {
        value: 2,
        max: 9,
        ariaLabel: "Coverage",
        size: "sm",
        tone: "warning",
        caption: "2 / 9",
      }),
    );

    expect(attr(html, '[role="progressbar"]', "aria-valuetext")).toBe("2 / 9");
    expect(attr(html, '[role="progressbar"]', "aria-valuenow")).toBe("2");
    expect(classes(html, ".progressTrack")).toEqual(["progress", "progressSm", "progressTrack"]);
    expect(classes(html, ".progressIndicator")).toContain("progressWarning");
    expect(text(html, "span")).toBe("2 / 9");
    expect(attr(html, "span", "aria-hidden")).toBe("true");
  });
});

describe("Card", () => {
  it("removes content padding when flush", () => {
    const html = render((h) =>
      Card.view(h, { title: "Journeys", flush: true, children: ["Table"], footer: ["Footer"] }),
    );

    expect(classes(html, "header")).toContain("cardHeaderFlush");
    expect(classes(html, "footer")).toContain("cardFooterFlush");
    expect(
      classes(
        render((h) => Card.view(h, { children: ["Plain"] })),
        "div",
      ),
    ).toEqual(["cardContent"]);
  });
});

describe("DescriptionList", () => {
  it("renders term and value rows in a horizontal layout by default", () => {
    const html = render((h) =>
      DescriptionList.view(h, {
        items: [
          { term: "Form", value: "I-9" },
          { term: "Template", value: "{{ applicant.name }}", format: "code" as const },
          { term: "Tags", value: [Badge.view(h, { label: "Hidden" })], format: "chips" as const },
          { term: "Notes" },
        ],
      }),
    );

    expect(classes(html, "dl")).toContain("horizontal");
    expect(findAll(html, ".rowHorizontal")).toHaveLength(4);
    expect(findAll(html, "dt").map(View.textOf)).toEqual(["Form", "Template", "Tags", "Notes"]);
    expect(text(html, "dd code")).toBe("{{ applicant.name }}");
    expect(classes(html, ".chips")).toContain("value");
    expect(findAll(html, "dd").map(View.textOf).at(-1)).toBe("—");
  });

  it("supports stacked rows, dividers, and a fixed term column", () => {
    const html = render((h) =>
      DescriptionList.view(h, {
        items: [
          { term: "Form", value: "I-9" },
          { term: "Template", value: "{{ applicant.name }}", format: "code" as const },
        ],
        layout: "stacked",
        dividers: true,
        emptyValue: "Not set",
      }),
    );
    const rows = findAll(html, ".rowStacked").map((row) => row.attrs["class"]);

    expect(classes(html, "dl")).toContain("stacked");
    expect(rows).toEqual(["rowStacked rowDivided", "rowStacked rowDivided rowDivider"]);
  });
});

describe("Stat", () => {
  it("pairs its label and value in a description list", () => {
    const html = render((h) =>
      Stat.view(h, { label: "Passing journeys", value: "4 / 4", description: "Expectations hold" }),
    );

    expect(text(html, "dt")).toBe("Passing journeys");
    expect(text(html, ".value")).toBe("4 / 4");
    expect(findAll(html, "dd").map(View.textOf)).toEqual(["4 / 4", "Expectations hold"]);
    expect(classes(html, "dl")).toEqual(["root", "tile"]);
  });

  it("tints tone tiles and announces delta direction", () => {
    const html = render((h) =>
      Stat.view(h, {
        label: "Gaps",
        value: "3",
        tone: "danger",
        delta: { value: "2", trend: "down", tone: "success", label: "since last release" },
      }),
    );

    expect(classes(html, "dl")).toContain("tileDanger");
    expect(classes(html, ".value")).toContain("danger");
    expect(classes(html, ".delta")).toContain("success");
    expect(text(html, ".delta")).toBe("Down 2 since last release");
    expect(
      classes(
        render((h) => Stat.view(h, { label: "A", value: "1", variant: "plain" })),
        "dl",
      ),
    ).toEqual(["root"]);
  });
});

describe("Legend", () => {
  it("renders a labelled list of decorative markers", () => {
    const html = render((h) =>
      Legend.view(h, {
        ariaLabel: "Widget states",
        orientation: "vertical",
        items: [
          {
            label: "Filled",
            value: "12",
            marker: { kind: "swatch", tone: "success", fill: "soft" },
          },
          {
            label: "Omitted",
            marker: { kind: "swatch", color: "var(--chart-3)", shape: "line", fill: "dashed" },
          },
          { label: "Shown", marker: { kind: "icon", icon: Eye } },
          { label: "Required", marker: { kind: "symbol", symbol: "*", tone: "danger" } },
        ],
      }),
    );
    const markers = findAll(html, ".marker");

    expect(attr(html, "ul", "role")).toBe("list");
    expect(attr(html, "ul", "aria-label")).toBe("Widget states");
    expect(classes(html, "ul")).toContain("vertical");
    expect(findAll(html, "li")).toHaveLength(4);
    expect(markers).toHaveLength(4);
    expect(classes(html, ".soft")).toEqual(["swatch", "square", "soft"]);
    expect(classes(html, ".lineDashed")).toEqual(["swatch", "line", "lineDashed"]);
    expect(findAll(html, "svg")).toHaveLength(1);
    expect(text(html, ".symbol")).toBe("*");
    expect(text(html, "li")).toBe("Filled12");
  });
});

describe("CodeBlock", () => {
  it("renders plain read-only code without a trailing empty line", () => {
    const html = render((h) => CodeBlock.view(h, { code: "{{ name }}\n" }));

    expect(text(html, "pre code")).toBe("{{ name }}");
    expect(findAll(html, "button")).toHaveLength(0);
    expect(findAll(html, '[role="region"]')).toHaveLength(0);
  });

  it("applies highlighter tokens and line numbers", () => {
    const html = render((h) =>
      CodeBlock.view(h, {
        code: "let a = 1\n// done",
        language: "javascript",
        lineNumbers: true,
        highlight: (code) =>
          code
            .split("\n")
            .map((line) =>
              line.startsWith("//")
                ? [{ text: line, kind: "comment" as const }]
                : [{ text: "let", kind: "keyword" as const }, { text: line.slice(3) }],
            ),
      }),
    );

    expect(findAll(html, ".line")).toHaveLength(2);
    expect(text(html, ".keyword")).toBe("let");
    expect(text(html, ".comment")).toBe("// done");
    expect(findAll(html, ".lineNumber").map(View.textOf)).toEqual(["1", "2"]);
    expect(attr(html, ".lineNumber", "aria-hidden")).toBe("true");
    expect(attr(html, "div", "data-language")).toBe("javascript");
  });

  it("caps its height as a focusable region and exposes copy state", () => {
    const html = render((h) =>
      CodeBlock.view(h, {
        code: "{}",
        title: "payload.json",
        maxHeight: "120px",
        copy: { onCopy: {} as never, isCopied: true },
      }),
    );

    expect(attr(html, '[role="region"]', "aria-label")).toBe("payload.json");
    expect(attr(html, '[role="region"]', "tabindex")).toBe("0");
    expect(text(html, ".title")).toBe("payload.json");
    expect(text(html, "button")).toBe("Copied");
    expect(text(html, '[role="status"]')).toBe("Copied");
  });

  it("floats the copy button when untitled and labels it by language", () => {
    const untitled = render((h) => CodeBlock.view(h, { code: "x", copy: { onCopy: {} as never } }));
    const titled = render((h) =>
      CodeBlock.view(h, { code: "x", language: "liquid", copy: { onCopy: {} as never } }),
    );

    expect(classes(untitled, "button")).toContain("copyFloating");
    expect(attr(untitled, "button", "aria-label")).toBe("Copy code");
    expect(text(titled, ".title")).toBe("liquid");
    expect(classes(titled, "button")).not.toContain("copyFloating");
  });
});
