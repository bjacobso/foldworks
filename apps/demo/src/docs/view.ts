import { highlight } from "@foldworks/code-editor";
import {
  createFreeformLayout,
  smoothPathForPoints,
  type DiagramDocument,
} from "@foldworks/diagram";
import { Badge, CodeBlock, Icon, InputGroup, Select } from "@foldworks/ui";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  GitBranch,
  RotateCcw,
  Search,
} from "@lucide/icons";
import { Option } from "effect";
import type { View } from "effect/ui";
import { Markdown, type Html } from "effect/ui/html";
import catalog from "virtual:foldworks-docs";
import { docsPath, sourceUrl, type ApiSymbol, type ModuleDoc, type PackageDoc } from "./catalog";
import { explorers, type Explorer } from "./explorer";
import { Message } from "./message";
import type { Model } from "./model";
import { groupPackages, packageIcon } from "./packages";
import "./styles.css";

export { catalog };
const cls = (...values: string[]) => values.map((value) => `docs-${value}`).join(" ");
const link = (h: Html.H<Message>, label: string, href: string, style = "link") =>
  h.a.class(cls(style)).attr("href", href).children(label);
const externalLink = (h: Html.H<Message>, label: string, href: string) =>
  h.a
    .class(cls("external"))
    .attr("href", href)
    .attr("target", "_blank")
    .attr("rel", "noreferrer")
    .children(label, Icon.view({ icon: ArrowUpRight, size: 13 }, h));
const paragraph = (h: Html.H<Message>, text: string) => h.p.class(cls("muted")).children(text);
const languageOf = (value: string | undefined) =>
  value === "ts" ? "typescript" : value === "js" ? "javascript" : value;
const moduleCount = catalog.reduce((count, pkg) => count + pkg.modules.length, 0);

const kindTones: Readonly<Record<ApiSymbol["kind"], Badge.Tone>> = {
  function: "info",
  class: "warning",
  value: "success",
  type: "accent",
  interface: "accent",
  enum: "warning",
  export: "muted",
};

const breadcrumbs = (
  h: Html.H<Message>,
  items: ReadonlyArray<readonly [string, string?] | readonly [string]>,
): View.Content<Message> =>
  h.nav
    .class(cls("breadcrumbs"))
    .attr("aria-label", "Breadcrumb")
    .children(
      ...items.flatMap(([label, href], index) => [
        ...(index ? [Icon.view({ icon: ChevronRight, size: 13 }, h)] : []),
        href
          ? h.a.attr("href", href).children(label)
          : h.span.attr("aria-current", "page").children(label),
      ]),
    );

const onThisPage = (
  h: Html.H<Message>,
  items: ReadonlyArray<Readonly<{ id: string; label: string; depth?: number }>>,
): View.Content<Message> =>
  h.aside
    .class(cls("rail"))
    .attr("aria-label", "On this page")
    .children(
      h.div.class(cls("rail-title")).children("On this page"),
      ...items.map((item) =>
        h.button
          .class(cls(item.depth ? "rail-link-nested" : "rail-link"))
          .attr("type", "button")
          .on("click", Message.JumpedTo({ id: item.id }))
          .children(item.label),
      ),
    );

// Diagram

const diagramDocuments = new Map(
  explorers.map((explorer) => {
    const grouped = new Map<string, { from: string; to: string; labels: string[] }>();
    for (const transition of explorer.transitions) {
      if (transition.from === transition.to) continue;
      const key = JSON.stringify([transition.from, transition.to]);
      const group = grouped.get(key) ?? { from: transition.from, to: transition.to, labels: [] };
      if (!group.labels.includes(transition.event)) group.labels.push(transition.event);
      grouped.set(key, group);
    }
    const groups = [...grouped.values()];
    const document: DiagramDocument<string, string> = {
      nodes: explorer.states.map((state) => ({ id: state, data: state })),
      annotations: [],
      edges: groups.map((group, index) => ({
        id: `edge-${index}`,
        source: { nodeId: group.from },
        target: { nodeId: group.to },
        data: group.labels.join(" / "),
      })),
    };
    const scene = createFreeformLayout<string, string, { text: string }>({
      nodeSize: () => ({ width: 220, height: 56 }),
      gap: 180,
      edgeRouting: "Curved",
      edgeSpacing: 46,
    })(document);
    return [explorer.id, { document, scene, groups }] as const;
  }),
);

const truncate = (text: string, max = 32) =>
  text.length > max ? text.slice(0, max - 1) + "…" : text;

const diagram = (
  explorer: Explorer,
  state: string,
  previous: Readonly<{ from: string; to: string }> | undefined,
  h: Html.H<Message>,
): View.Content<Message> => {
  const { document, scene, groups } = diagramDocuments.get(explorer.id)!;
  const pad = 48;
  const bounds = scene.bounds;
  const edges = scene.edges.map((edge, index) => {
    const group = groups[Number(edge.id.slice("edge-".length))] ?? groups[index]!;
    const semantic = document.edges.find((item) => item.id === edge.id)!;
    const isLast =
      previous !== undefined && group.from === previous.from && group.to === previous.to;
    const tone: "idle" | "available" | "last" = isLast
      ? "last"
      : group.from === state
        ? "available"
        : "idle";
    return { edge, label: semantic.data, tone };
  });
  // Draw idle edges first so highlighted paths and labels stay on top.
  const order = { idle: 0, available: 1, last: 2 } as const;
  edges.sort((a, b) => order[a.tone] - order[b.tone]);
  return h.div.class(cls("diagram")).children(
    h.svg
      .attr(
        "viewBox",
        `${bounds.x - pad} ${bounds.y - pad} ${bounds.width + pad * 2} ${bounds.height + pad * 2}`,
      )
      .style({ aspectRatio: `${bounds.width + pad * 2} / ${bounds.height + pad * 2}` })
      .attr("role", "img")
      .attr(
        "aria-label",
        `${explorer.title} state machine; active state ${state}. Full transitions listed below.`,
      )
      .children(
        h.defs.children(
          ...(["idle", "available", "last"] as const).map((tone) =>
            h.marker
              .id(`docs-arrow-${explorer.id}-${tone}`)
              .attr("viewBox", "0 0 10 10")
              .attr("refX", "9")
              .attr("refY", "5")
              .attr("markerWidth", "7")
              .attr("markerHeight", "7")
              .attr("orient", "auto-start-reverse")
              .children(h.path.attr("d", "M 1 1 L 9 5 L 1 9 z").class(`docs-arrow-${tone}`)),
          ),
        ),
        ...edges.map(({ edge, label, tone }) =>
          h.path
            .attr("d", smoothPathForPoints(edge.points))
            .class(`docs-edge docs-edge-${tone}`)
            .attr("marker-end", `url(#docs-arrow-${explorer.id}-${tone})`)
            .children(h.el("title").children(label)),
        ),
        ...[...scene.nodes.values()].map((node) => {
          const isActive = node.id === state;
          return h.g.class(isActive ? "docs-node docs-node-active" : "docs-node").children(
            h.rect
              .attr("x", String(node.x))
              .attr("y", String(node.y))
              .attr("width", String(node.width))
              .attr("height", String(node.height))
              .attr("rx", "12"),
            ...(node.id === explorer.initial
              ? [
                  h.circle
                    .attr("cx", String(node.x + 18))
                    .attr("cy", String(node.y + node.height / 2))
                    .attr("r", "3.5")
                    .class("docs-node-initial"),
                ]
              : []),
            h.svgText
              .attr("x", String(node.x + node.width / 2))
              .attr("y", String(node.y + node.height / 2 + 4.5))
              .attr("text-anchor", "middle")
              .class("docs-node-label")
              .children(node.id),
          );
        }),
        ...edges.flatMap(({ edge, label, tone }) => {
          if (!edge.labelPosition) return [];
          const text = truncate(label);
          const width = text.length * 6.1 + 14;
          const { x, y } = edge.labelPosition;
          return [
            h.g.class(`docs-edge-label docs-edge-label-${tone}`).children(
              h.rect
                .attr("x", String(x - width / 2))
                .attr("y", String(y - 10))
                .attr("width", String(width))
                .attr("height", "20")
                .attr("rx", "10"),
              h.svgText
                .attr("x", String(x))
                .attr("y", String(y + 3.5))
                .attr("text-anchor", "middle")
                .children(text),
            ),
          ];
        }),
      ),
    h.div
      .class(cls("legend"))
      .attr("aria-hidden", "true")
      .children(
        h.span.children(h.i.class(cls("legend-swatch", "legend-active")), "Current state"),
        h.span.children(h.i.class(cls("legend-line", "legend-available")), "Available"),
        h.span.children(h.i.class(cls("legend-line", "legend-last")), "Last transition"),
        h.span.children(h.i.class(cls("legend-dot")), "Initial"),
      ),
  );
};

// State machine explorer

const explorerView = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const explorer = explorers.find((item) => item.id === model.explorer) ?? explorers[0]!;
  const snapshot = explorer.replay(model.events);
  const last = snapshot.trace.at(-1);
  return h.section
    .class(cls("explorer"))
    .id("state-machine")
    .children(
      h.header.class(cls("explorer-header")).children(
        h.div
          .class(cls("explorer-title"))
          .children(
            h.span
              .class(cls("explorer-icon"))
              .children(Icon.view({ icon: GitBranch, size: 16 }, h)),
            h.div.children(
              h.h2.children("State machine explorer"),
              h.p.children(`${explorer.states.length} states · ${explorer.events.length} messages`),
            ),
          ),
        h.div.class(cls("explorer-controls")).children(
          Badge.view({ label: "Real reducer", tone: "success", dot: true }, h),
          Select.control(
            {
              value: explorer.id,
              ariaLabel: "Reducer to explore",
              options: explorers.map((item) => ({ value: item.id, label: item.title })),
              onChange: (id) => Message.SelectedExplorer({ id }),
            },
            h,
          ),
          h.button
            .class(cls("icon-button"))
            .attr("type", "button")
            .attr("aria-label", "Reset")
            .attr("title", "Reset to the initial state")
            .on("click", Message.Reset())
            .disabled(model.events.length === 0)
            .children(Icon.view({ icon: RotateCcw, size: 14 }, h)),
        ),
      ),
      h.p.class(cls("explorer-description")).children(explorer.description),
      diagram(explorer, snapshot.state, last, h),
      h.div.class(cls("explorer-panel")).children(
        h.div.class(cls("events")).children(
          h.div
            .class(cls("panel-heading"))
            .children(
              h.h3.children("Send a message"),
              h.p
                .attr("role", "status")
                .attr("aria-live", "polite")
                .class(cls("sr-only"))
                .children(`Current state: ${snapshot.state}`),
            ),
          h.div
            .class(cls("current-state"))
            .children(
              h.span.class(cls("current-dot")),
              h.span.children("Current state"),
              h.strong.children(snapshot.state),
            ),
          h.div.class(cls("event-list")).children(
            ...explorer.events.map((event) => {
              const next = explorer.replay([...model.events, event]).state;
              const changes = next !== snapshot.state;
              return h.button
                .class(cls("event", ...(changes ? [] : ["event-noop"])))
                .attr("type", "button")
                .attr("aria-label", event)
                .on("click", Message.SentEvent({ event }))
                .children(
                  h.code.children(event),
                  h.span
                    .class(cls("event-target"))
                    .children(
                      ...(changes
                        ? [Icon.view({ icon: ArrowRight, size: 12 }, h), next]
                        : ["No change"]),
                    ),
                );
            }),
          ),
        ),
        h.div.class(cls("model-panel")).children(
          CodeBlock.view(
            {
              title: "Current model",
              language: "json",
              highlight,
              code: JSON.stringify(snapshot.model, null, 2),
              wrap: true,
              maxHeight: "300px",
            },
            h,
          ),
        ),
      ),
      h.div.class(cls("trace")).children(
        h.div
          .class(cls("panel-heading"))
          .children(
            h.h3.children("Message trace"),
            h.span
              .class(cls("muted"))
              .children(
                snapshot.trace.length
                  ? `${snapshot.trace.length} message${snapshot.trace.length === 1 ? "" : "s"}${snapshot.trace.length > 8 ? " · showing last 8" : ""}`
                  : "Send a message to record a trace",
              ),
          ),
        ...(snapshot.trace.length
          ? [
              h.ol.class(cls("trace-list")).children(
                ...snapshot.trace.slice(-8).map((item, index, items) =>
                  h.li
                    .class(
                      cls("trace-row", ...(index === items.length - 1 ? ["trace-latest"] : [])),
                    )
                    .children(
                      h.span
                        .class(cls("trace-index"))
                        .children(String(snapshot.trace.length - items.length + index + 1)),
                      h.code.children(item.event),
                      h.span
                        .class(cls("trace-path"))
                        .children(
                          item.from === item.to
                            ? `${item.from} (unchanged)`
                            : `${item.from} → ${item.to}`,
                        ),
                      ...(item.commands
                        ? [
                            Badge.view(
                              {
                                label: `${item.commands} command${item.commands === 1 ? "" : "s"}`,
                                tone: "info",
                              },
                              h,
                            ),
                          ]
                        : []),
                      ...(item.outMessage
                        ? [
                            Badge.view(
                              { label: `out ${item.outMessage}`, tone: "accent", mono: true },
                              h,
                            ),
                          ]
                        : []),
                    ),
                ),
              ),
            ]
          : []),
      ),
      h.details.class(cls("details")).children(
        h.summary.children(
          `All ${explorer.transitions.length} transitions, including unchanged states`,
        ),
        h.div.class(cls("table-wrap")).children(
          h.table.children(
            h.thead.children(
              h.tr.children(
                ...["From", "Message", "To", "Commands", "Out message"].map((label) =>
                  h.th.attr("scope", "col").children(label),
                ),
              ),
            ),
            h.tbody.children(
              ...explorer.transitions.map((item) => {
                const tr = item.from === snapshot.state ? h.tr.class(cls("row-current")) : h.tr;
                const toTd = item.from === item.to ? h.td.class(cls("muted")) : h.td;
                return tr.children(
                  h.td.children(item.from),
                  h.td.children(h.code.children(item.event)),
                  toTd.children(item.to),
                  h.td.children(String(item.commands)),
                  h.td.children(item.outMessage ? h.code.children(item.outMessage) : "—"),
                );
              }),
            ),
          ),
        ),
      ),
    );
};

// Module reference

const contractTitle = (kind: ModuleDoc["contracts"][number]["kind"]) =>
  kind === "model" ? "Model schema" : kind === "outMessages" ? "Outgoing messages" : "Messages";

const symbolView = (
  module: ModuleDoc,
  symbol: ApiSymbol,
  index: number,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.article
    .class(cls("symbol"))
    .id(`symbol-${index}`)
    .children(
      h.div
        .class(cls("symbol-heading"))
        .children(
          h.h3.children(symbol.name),
          Badge.view({ label: symbol.kind, tone: kindTones[symbol.kind], variant: "outline" }, h),
          externalLink(h, `L${symbol.line}`, sourceUrl(module.path, symbol.line)),
        ),
      ...(symbol.description
        ? [h.p.class(cls("symbol-description")).children(symbol.description)]
        : []),
      CodeBlock.view(
        {
          code: symbol.signature,
          language: "typescript",
          highlight,
          wrap: true,
          maxHeight: "360px",
          ariaLabel: `${symbol.name} signature`,
        },
        h,
      ),
      ...(symbol.source !== symbol.signature
        ? [
            h.details.class(cls("details")).children(
              h.summary.children("Declaration source"),
              CodeBlock.view(
                {
                  code: symbol.source,
                  language: "typescript",
                  highlight,
                  maxHeight: "480px",
                  lineNumbers: true,
                  ariaLabel: `${symbol.name} declaration`,
                },
                h,
              ),
            ),
          ]
        : []),
    );

const moduleView = (
  pkg: PackageDoc,
  module: ModuleDoc,
  h: Html.H<Message>,
): View.Content<Message> =>
  h.div.children(
    h.header
      .class(cls("page-header"))
      .children(
        h.div.class(cls("eyebrow")).children("Module"),
        h.div.class(cls("title-row")).children(h.h1.class(cls("mono-title")).children(module.id)),
        h.div
          .class(cls("meta"))
          .children(
            h.code.children(module.path),
            h.span.children(`${module.symbols.length} exports`),
            ...module.contracts.map((contract) =>
              h.span.children(
                `${contract.fields.length} ${contractTitle(contract.kind).toLowerCase()}`,
              ),
            ),
            externalLink(h, "View source", sourceUrl(module.path)),
          ),
      ),
    ...module.contracts.map((contract) =>
      h.section
        .class(cls("card"))
        .id(`contract-${contract.kind}`)
        .children(
          h.div
            .class(cls("card-header"))
            .children(
              h.h3.children(contractTitle(contract.kind)),
              Badge.view({ label: String(contract.fields.length), tone: "muted" }, h),
            ),
          h.table
            .class(cls("contract-table"))
            .children(
              h.thead.children(
                h.tr.children(
                  ...["Name", contract.kind === "model" ? "Schema" : "Payload"].map((label) =>
                    h.th.attr("scope", "col").children(label),
                  ),
                ),
              ),
              h.tbody.children(
                ...contract.fields.map((field) =>
                  h.tr.children(
                    h.td.children(h.code.class(cls("field-name")).children(field.name)),
                    h.td.children(
                      h.code.children(field.schema),
                      ...(field.description ? [paragraph(h, field.description)] : []),
                    ),
                  ),
                ),
              ),
            ),
        ),
    ),
    h.div
      .class(cls("section-title"))
      .id("exported-api")
      .children(
        h.h2.children("Exported API"),
        Badge.view({ label: String(module.symbols.length), tone: "muted" }, h),
      ),
    ...module.symbols.map((symbol, index) => symbolView(module, symbol, index, h)),
    ...(module.imports.length
      ? [
          h.section
            .class(cls("section"))
            .id("imports")
            .children(
              h.h2.children("Imports & re-exports"),
              h.div
                .class(cls("chips"))
                .children(
                  ...module.imports.map((item) =>
                    item.startsWith("@foldworks/")
                      ? link(
                          h,
                          item,
                          docsPath(item.slice("@foldworks/".length).split("/")[0]),
                          "chip-link",
                        )
                      : h.code.children(item),
                  ),
                ),
            ),
        ]
      : []),
    h.nav.class(cls("pager")).children(
      ...[-1, 1].flatMap((offset): ReadonlyArray<View.Content<Message>> => {
        const index = pkg.modules.indexOf(module) + offset;
        const target = pkg.modules[index];
        return target
          ? [
              h.a
                .class(cls(offset < 0 ? "pager-prev" : "pager-next"))
                .attr("href", docsPath(pkg.id, target.id))
                .children(
                  h.span.children(offset < 0 ? "Previous" : "Next"),
                  h.strong.children(target.id),
                ),
            ]
          : [h.span.children()];
      }),
    ),
  );

const readmeView = (pkg: PackageDoc, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .class(cls("markdown"))
    .id("guide")
    .children(
      ...Markdown.viewBlocks(h, Markdown.decodeDocument(pkg.readme), {
        views: {
          CodeBlock: (mdH, block) => {
            const language = languageOf(Option.getOrUndefined(block.language));
            return CodeBlock.view(
              {
                code: block.value,
                wrap: false,
                maxHeight: "500px",
                highlight,
                ...(language ? { language, title: language } : {}),
              },
              mdH,
            );
          },
          Link: (mdH, node, children) => {
            const href = /^(?:https?:|mailto:|#|\/)/.test(node.url)
              ? node.url
              : new URL(
                  node.url,
                  `https://github.com/bjacobso/foldworks/blob/main/packages/${pkg.id}/README.md`,
                ).href;
            return mdH.a.attr("href", href).children(...children);
          },
        },
      }),
    );

const packageHome = (pkg: PackageDoc, model: Model, h: Html.H<Message>): View.Content<Message> => {
  const internal = pkg.dependencies.filter((item) => item.startsWith("@foldworks/"));
  return h.div.children(
    h.header.class(cls("page-header")).children(
      h.div
        .class(cls("title-row"))
        .children(
          h.span
            .class(cls("package-mark"))
            .children(Icon.view({ icon: packageIcon(pkg.id), size: 22 }, h)),
          h.div
            .class(cls("title-copy"))
            .children(
              h.h1.children(pkg.name),
              h.p.class(cls("lead-small")).children(pkg.description),
            ),
        ),
      h.div
        .class(cls("install"))
        .id("install")
        .children(
          h.span.class(cls("install-prompt")).children("$"),
          h.code.children(`pnpm add ${pkg.name}`),
        ),
      h.dl
        .class(cls("facts"))
        .children(
          h.div.children(h.dt.children("Version"), h.dd.children(pkg.version)),
          h.div.children(h.dt.children("Modules"), h.dd.children(String(pkg.modules.length))),
          h.div.children(
            h.dt.children("Entrypoints"),
            h.dd.children(String(pkg.entrypoints.length)),
          ),
          h.div.children(
            h.dt.children("Source"),
            h.dd.children(externalLink(h, `packages/${pkg.id}`, sourceUrl(`packages/${pkg.id}`))),
          ),
        ),
    ),
    ...(pkg.id === "sidebar" || pkg.id === "ui" ? [explorerView(model, h)] : []),
    readmeView(pkg, h),
    h.section
      .class(cls("section"))
      .id("entrypoints")
      .children(
        h.h2.children("Package entrypoints"),
        h.div.class(cls("chips")).children(...pkg.entrypoints.map((item) => h.code.children(item))),
      ),
    h.section
      .class(cls("section"))
      .id("dependencies")
      .children(
        h.h2.children("Dependencies"),
        ...(internal.length
          ? [
              h.div.class(cls("dependency-grid")).children(
                ...internal.map((item) => {
                  const id = item.slice("@foldworks/".length);
                  return h.a
                    .class(cls("dependency"))
                    .attr("href", docsPath(id))
                    .children(
                      Icon.view({ icon: packageIcon(id), size: 15 }, h),
                      h.span.children(item),
                    );
                }),
              ),
            ]
          : []),
        h.div
          .class(cls("chips"))
          .children(
            ...pkg.dependencies
              .filter((item) => !item.startsWith("@foldworks/"))
              .map((item) => h.code.children(item)),
          ),
      ),
  );
};

const moduleNav = (
  pkg: PackageDoc,
  moduleId: string,
  model: Model,
  h: Html.H<Message>,
): View.Content<Message> => {
  const query = model.moduleQuery.toLowerCase().trim();
  const modules = pkg.modules.filter((item) => item.id.toLowerCase().includes(query));
  const groups = new Map<string, ModuleDoc[]>();
  for (const item of modules) {
    const slash = item.id.lastIndexOf("/");
    const group = slash === -1 ? "" : item.id.slice(0, slash);
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  const moduleLink = (item: ModuleDoc, label: string) =>
    link(
      h,
      label,
      docsPath(pkg.id, item.id),
      item.id === moduleId ? "module-active" : "module-link",
    );
  return h.nav
    .class(cls("module-nav"))
    .attr("aria-label", "Module reference")
    .children(
      h.a
        .class(cls("module-nav-package"))
        .attr("href", docsPath(pkg.id))
        .children(Icon.view({ icon: packageIcon(pkg.id), size: 15 }, h), h.span.children(pkg.id)),
      link(
        h,
        "Overview & usage",
        docsPath(pkg.id),
        moduleId === "" ? "module-active" : "module-link",
      ),
      ...(pkg.modules.length > 12
        ? [
            InputGroup.view(
              {
                prefix: [Icon.view({ icon: Search, size: 13 }, h)],
                control: InputGroup.input(
                  {
                    value: model.moduleQuery,
                    ariaLabel: "Filter modules",
                    placeholder: `Filter ${pkg.modules.length} modules`,
                    onInput: (query) => Message.FilteredModules({ query }),
                  },
                  h,
                ),
              },
              h,
            ),
          ]
        : []),
      ...[...groups.entries()].flatMap(([group, items]) => [
        h.div.class(cls("nav-group")).children(group ? `${group}/` : "Modules"),
        ...items.map((item) => moduleLink(item, group ? item.id.slice(group.length + 1) : item.id)),
      ]),
      ...(modules.length
        ? []
        : [h.p.class(cls("muted", "nav-empty")).children("No modules match.")]),
    );
};

const packageView = (
  pkg: PackageDoc,
  moduleId: string,
  model: Model,
  h: Html.H<Message>,
): View.Content<Message> => {
  const module = pkg.modules.find((item) => item.id === moduleId);
  const hasExplorer = pkg.id === "sidebar" || pkg.id === "ui";
  const rail = module
    ? onThisPage(h, [
        ...module.contracts.map((contract) => ({
          id: `contract-${contract.kind}`,
          label: contractTitle(contract.kind),
        })),
        { id: "exported-api", label: "Exported API" },
        ...module.symbols.map((symbol, index) => ({
          id: `symbol-${index}`,
          label: symbol.name,
          depth: 1,
        })),
        ...(module.imports.length ? [{ id: "imports", label: "Imports & re-exports" }] : []),
      ])
    : moduleId
      ? undefined
      : onThisPage(h, [
          { id: "install", label: "Install" },
          ...(hasExplorer ? [{ id: "state-machine", label: "State machine explorer" }] : []),
          { id: "guide", label: "Guide" },
          { id: "entrypoints", label: "Entrypoints" },
          { id: "dependencies", label: "Dependencies" },
        ]);
  return h.div.class(cls("package-layout")).children(
    moduleNav(pkg, moduleId, model, h),
    h.article
      .class(cls("article"))
      .id("docs-top")
      .children(
        breadcrumbs(h, [
          ["Docs", docsPath()],
          ...(moduleId
            ? [[pkg.name, docsPath(pkg.id)] as const, [moduleId] as const]
            : [[pkg.name] as const]),
        ]),
        moduleId && !module
          ? h.div
              .class(cls("empty"))
              .children(
                h.h2.children("Module not found"),
                paragraph(h, `${pkg.name} has no public module named “${moduleId}”.`),
                link(h, "Back to package overview", docsPath(pkg.id)),
              )
          : module
            ? moduleView(pkg, module, h)
            : packageHome(pkg, model, h),
      ),
    ...(rail ? [rail] : []),
  );
};

// Overview

const packageCard = (pkg: PackageDoc, query: string, h: Html.H<Message>): View.Content<Message> =>
  h.a
    .class(cls("package-card"))
    .attr("href", docsPath(pkg.id))
    .children(
      h.div
        .class(cls("card-top"))
        .children(
          h.span
            .class(cls("package-mark", "package-mark-small"))
            .children(Icon.view({ icon: packageIcon(pkg.id), size: 17 }, h)),
          h.h3.children(pkg.id),
          Icon.view({ icon: ArrowRight, size: 15 }, h),
        ),
      h.p.children(pkg.description),
      h.div
        .class(cls("card-footer"))
        .children(
          h.code.children(pkg.name),
          h.span.children(`${pkg.modules.length} module${pkg.modules.length === 1 ? "" : "s"}`),
        ),
      ...(query
        ? [
            h.div.class(cls("matching-modules")).children(
              ...pkg.modules
                .filter((module) =>
                  `${module.id} ${module.symbols.map((symbol) => symbol.name).join(" ")}`
                    .toLowerCase()
                    .includes(query),
                )
                .slice(0, 4)
                .map((module) => h.span.children(module.id)),
            ),
          ]
        : []),
    );

const overview = (model: Model, h: Html.H<Message>): View.Content<Message> => {
  const query = model.query.toLowerCase().trim();
  const matches = catalog.filter((pkg) =>
    `${pkg.name} ${pkg.description} ${pkg.modules.map((module) => `${module.id} ${module.symbols.map((symbol) => symbol.name).join(" ")}`).join(" ")}`
      .toLowerCase()
      .includes(query),
  );
  return h.div.class(cls("overview")).children(
    h.header.class(cls("hero")).children(
      h.div.class(cls("eyebrow")).children("Foldworks documentation"),
      h.h1.class(cls("hero-title")).children("Understand the pieces.\nBuild the whole."),
      h.p
        .class(cls("lead"))
        .children(
          "Explore the modules, follow the messages, and watch state change. A living reference generated from the code you actually ship.",
        ),
      h.div
        .class(cls("hero-stats"))
        .children(
          h.div.children(h.strong.children(String(catalog.length)), h.span.children("packages")),
          h.div.children(h.strong.children(String(moduleCount)), h.span.children("source modules")),
          h.div.children(
            h.strong.children(String(explorers.length)),
            h.span.children("live state machines"),
          ),
        ),
      h.div.class(cls("search")).children(
        InputGroup.view(
          {
            prefix: [Icon.view({ icon: Search, size: 16 }, h)],
            control: InputGroup.input(
              {
                value: model.query,
                ariaLabel: "Search documentation",
                placeholder: "Search packages, modules, or exports…",
                onInput: (query) => Message.Searched({ query }),
              },
              h,
            ),
          },
          h,
        ),
        h.div
          .attr("role", "status")
          .attr("aria-live", "polite")
          .class(cls("search-status"))
          .children(
            query ? `${matches.length} matching package${matches.length === 1 ? "" : "s"}` : "",
          ),
      ),
    ),
    ...(query
      ? [
          h.div
            .class(cls("package-grid"))
            .children(...matches.map((pkg) => packageCard(pkg, query, h))),
          ...(matches.length
            ? []
            : [
                h.div
                  .class(cls("empty"))
                  .children(
                    h.h2.children("No matches"),
                    paragraph(h, "Try a component name such as Button or EditableText."),
                  ),
              ]),
        ]
      : groupPackages(catalog).map((group) =>
          h.section
            .class(cls("package-group"))
            .children(
              h.div
                .class(cls("group-heading"))
                .children(
                  h.h2.children(group.title),
                  h.span.children(String(group.packages.length)),
                ),
              h.div
                .class(cls("package-grid"))
                .children(...group.packages.map((pkg) => packageCard(pkg, query, h))),
            ),
        )),
    h.div
      .class(cls("overview-explorer"))
      .children(
        h.div.class(cls("group-heading")).children(h.h2.children("See it run")),
        paragraph(
          h,
          "Every edge below was discovered by executing the package's own update function. Send messages and watch the model change.",
        ),
        explorerView(model, h),
      ),
    h.section
      .class(cls("generation-note"))
      .children(
        h.h2.children("Documentation that follows the code"),
        paragraph(
          h,
          "Package metadata, public source modules, JSDoc, schemas, and messages are discovered automatically. READMEs provide the usage guides. Reducer explorers use explicit event samples and state projections; add an adapter to document another interaction.",
        ),
        externalLink(h, "Download the generated catalog", "/docs/manifest.json"),
      ),
  );
};

export const view = (
  model: Model,
  viewInputs: { packageId: string; moduleId: string },
  h: Html.H<Message>,
): View.Content<Message> => {
  const pkg = catalog.find((item) => item.id === viewInputs.packageId);
  return h.div
    .class(cls("viewport"))
    .attr("data-docs-page", "true")
    .children(
      viewInputs.packageId && !pkg
        ? h.div
            .class(cls("overview"))
            .children(
              h.div
                .class(cls("empty"))
                .children(
                  h.h1.children("Package not found"),
                  paragraph(h, `There is no Foldworks package named “${viewInputs.packageId}”.`),
                  link(h, "Browse all packages", docsPath()),
                ),
            )
        : pkg
          ? packageView(pkg, viewInputs.moduleId, model, h)
          : overview(model, h),
    );
};
