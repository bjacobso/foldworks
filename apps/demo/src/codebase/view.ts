import { Box, FileText, FolderGit2, Search, type LucideIconData } from "@lucide/icons";
import { Badge, Icon, applySx } from "@foldworks/ui";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { styles as s } from "./styles";

const navItem = <Message>(
  label: string,
  icon: LucideIconData,
  selected: boolean,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div
    .pipe(applySx(s.navItem, selected && s.navSelected))
    .children(Icon.view(h, { icon, size: 12 }), h.span.pipe(applySx(s.navText)).children(label));

type DiffTone = "plain" | "file" | "hunk" | "added" | "removed";

const diffLine = <Message>(
  number: string,
  code: string,
  tone: DiffTone,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.span
    .pipe(
      applySx(
        s.line,
        tone === "file" && s.fileLine,
        tone === "hunk" && s.hunkLine,
        tone === "added" && s.addedLine,
        tone === "removed" && s.removedLine,
      ),
    )
    .children(
      h.span.pipe(applySx(s.lineNumber)).children(number),
      h.span.pipe(applySx(s.lineCode)).children(code.length === 0 ? " " : code),
    );

const fact = <Message>(label: string, value: string, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .pipe(applySx(s.fact))
    .children(h.span(label), h.span.pipe(applySx(s.factValue)).children(value));

export const view = <Message>(h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(s.root)).children(
    h.div
      .pipe(applySx(s.intro))
      .children(
        h.div
          .pipe(applySx(s.introCopy))
          .children(
            h.div.pipe(applySx(s.eyebrow)).children("Project workspace example"),
            h.h2
              .pipe(applySx(s.introTitle))
              .children("Explore a repository as living documentation."),
            h.p
              .pipe(applySx(s.introText))
              .children(
                "The source-backed server indexes packages, Markdown, history, and the working tree. This deterministic fixture shows the same workbench without requiring a Git checkout in the browser.",
              ),
          ),
        h.div
          .pipe(applySx(s.live))
          .children(h.span.pipe(applySx(s.liveDot)), "Repository connected"),
      ),
    h.section.pipe(applySx(s.workbench)).children(
      h.aside
        .pipe(applySx(s.sidebar))
        .attr("aria-label", "Repository navigation")
        .children(
          h.div
            .pipe(applySx(s.repo))
            .children(
              h.span
                .pipe(applySx(s.repoIcon))
                .children(Icon.view(h, { icon: FolderGit2, size: 14 })),
              "foldworks",
            ),
          h.div
            .pipe(applySx(s.search))
            .children(Icon.view(h, { icon: Search, size: 13 }), "Search repository…"),
          h.div
            .pipe(applySx(s.switcher))
            .children(
              h.span.pipe(applySx(s.switchItem, s.switchActive)).children("Packages"),
              h.span.pipe(applySx(s.switchItem)).children("Files"),
              h.span.pipe(applySx(s.switchItem)).children("Changes"),
            ),
          h.div.pipe(applySx(s.sectionLabel)).children("Workspace packages"),
          h.nav
            .pipe(applySx(s.nav))
            .children(
              navItem("foldworks", Box, false, h),
              navItem("@foldworks/agent", Box, false, h),
              navItem("@foldworks/code-editor", Box, false, h),
              navItem("@foldworks/codebase", Box, true, h),
              navItem("@foldworks/data-grid", Box, false, h),
              navItem("@foldworks/editor", Box, false, h),
              navItem("@foldworks/ui", Box, false, h),
            ),
          h.div.pipe(applySx(s.sectionLabel)).children("Documentation"),
          h.nav
            .pipe(applySx(s.nav))
            .children(
              navItem("Repository overview", FileText, false, h),
              navItem("Codebase overview", FileText, false, h),
              navItem("Workbench guide", FileText, false, h),
            ),
        ),
      h.div
        .pipe(applySx(s.main))
        .children(
          h.div
            .pipe(applySx(s.mainHeader))
            .children(
              h.span.pipe(applySx(s.path)).children("@foldworks/codebase / changes"),
              h.div
                .pipe(applySx(s.tabs))
                .children(
                  h.span.pipe(applySx(s.tab)).children("Overview"),
                  h.span.pipe(applySx(s.tab)).children("Source"),
                  h.span.pipe(applySx(s.tab, s.tabActive)).children("Changes"),
                  h.span.pipe(applySx(s.tab)).children("History"),
                ),
            ),
          h.div
            .pipe(applySx(s.content))
            .children(
              h.div
                .pipe(applySx(s.diffSwitcher))
                .children(
                  h.span.pipe(applySx(s.tab)).children("Unstaged"),
                  h.span.pipe(applySx(s.tab, s.tabActive)).children("Staged"),
                  h.span.pipe(applySx(s.tab)).children("Branch"),
                ),
              h.div
                .pipe(applySx(s.codeCard))
                .children(
                  h.div
                    .pipe(applySx(s.codeHeader))
                    .children(h.span("staged · packages/codebase"), h.span("base origin/main")),
                  h.pre
                    .pipe(applySx(s.code))
                    .children(
                      diffLine(
                        "1",
                        "diff --git a/packages/codebase/src/server.ts b/packages/codebase/src/server.ts",
                        "file",
                        h,
                      ),
                      diffLine("2", "index 1b5c13a..fc2268a 100644", "plain", h),
                      diffLine("3", "--- a/packages/codebase/src/server.ts", "plain", h),
                      diffLine("4", "+++ b/packages/codebase/src/server.ts", "plain", h),
                      diffLine(
                        "5",
                        "@@ -54,6 +54,12 @@ export const startCodebaseServer = async",
                        "hunk",
                        h,
                      ),
                      diffLine(
                        "6",
                        "   const config = await resolveCodebaseConfig(input);",
                        "plain",
                        h,
                      ),
                      diffLine("7", "+  const clients = new Set<ServerResponse>();", "added", h),
                      diffLine("8", "+  const watchers: FSWatcher[] = [];", "added", h),
                      diffLine(
                        "9",
                        "   let cachedSnapshot: RepositorySnapshot | undefined;",
                        "plain",
                        h,
                      ),
                      diffLine("10", "", "plain", h),
                      diffLine("11", "-  return createServer(handler);", "removed", h),
                      diffLine(
                        "12",
                        "+  return listen({ server, config, watchers, clients });",
                        "added",
                        h,
                      ),
                      diffLine("13", " }", "plain", h),
                      diffLine("14", "", "plain", h),
                      diffLine(
                        "15",
                        "diff --git a/.conductor/settings.toml b/.conductor/settings.toml",
                        "file",
                        h,
                      ),
                      diffLine("16", "@@ -0,0 +1,4 @@", "hunk", h),
                      diffLine("17", "+[scripts.run.codebase]", "added", h),
                      diffLine("18", '+command = "pnpm codebase --host 0.0.0.0"', "added", h),
                    ),
                ),
            ),
        ),
      h.aside
        .pipe(applySx(s.inspector))
        .attr("aria-label", "Repository context")
        .children(
          h.div(
            h.h3.pipe(applySx(s.inspectorTitle)).children("@foldworks/codebase"),
            h.p
              .pipe(applySx(s.inspectorText))
              .children("Live repository documentation, source, history, and Git diffs."),
          ),
          h.div
            .pipe(applySx(s.factGroup))
            .children(
              h.div.pipe(applySx(s.factTitle)).children("Repository"),
              fact("Branch", "feature/codebase", h),
              fact("Revision", "881385b", h),
              fact("Base", "origin/main", h),
            ),
          h.div(
            h.div.pipe(applySx(s.factTitle)).children("Working tree"),
            h.div
              .pipe(applySx(s.chips))
              .children(
                h.span.pipe(applySx(s.chip)).children("3 staged"),
                h.span.pipe(applySx(s.chip)).children("1 modified"),
              ),
          ),
          h.div(
            h.div.pipe(applySx(s.factTitle)).children("Package"),
            fact("Path", "packages/codebase", h),
            fact("Documents", "1", h),
            fact("Mode", "read-only", h),
          ),
          h.div(
            h.div.pipe(applySx(s.factTitle)).children("Capabilities"),
            h.div
              .pipe(applySx(s.chips))
              .children(
                Badge.view(h, { label: "Live refresh", tone: "success", dot: true }),
                Badge.view(h, { label: "Safe paths" }),
                Badge.view(h, { label: "Git history" }),
              ),
          ),
        ),
    ),
    h.p
      .pipe(applySx(s.footnote))
      .children(
        "Run the source-backed version inside any checkout with ",
        h.code.pipe(applySx(s.command)).children("pnpm codebase"),
        ". In a remote sandbox, bind to ",
        h.code.pipe(applySx(s.command)).children("0.0.0.0"),
        " and use its authenticated port forwarding.",
      ),
  );
