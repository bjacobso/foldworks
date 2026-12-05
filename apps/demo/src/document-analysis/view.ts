import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { PdfViewer } from "@foldworks/pdf-viewer";
import * as Graph from "@foldworks/diagram/graph";
import { HighlightedText } from "@foldworks/text-intelligence";
import { ProseDiff } from "@foldworks/diff-viewer";
import { Alert, applySx, Button, Citation } from "@foldworks/ui";
import { graphDocument, quote, revisedQuote } from "./fixture";
import type { Model } from "./model";
import { Message } from "./message";
import { styles } from "./styles";

export const view = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.root)).children(
    h.div.pipe(applySx(styles.pdf)).children(
      PdfViewer.view(
        {
          model: model.viewer,
          toParentMessage: (message) => Message.GotViewerMessage({ message }),
          label: "Synthetic agreement",
          selectableText: true,
          onSelectText: (selection) => Message.SelectedPdfText({ selection }),
          highlights: [
            {
              key: "quote",
              regions: model.regions,
              label: "Schedule bidding evidence",
              tone: "warning",
              isSelected: model.selectedKey === "quote",
              onClick: Message.SelectedRange({ key: "quote" }),
            },
          ],
          banner: Alert.view(
            {
              title: "Synthetic document",
              description: "Select text to inspect its provenance. Pages render near the viewport.",
            },
            h,
          ),
        },
        h,
      ),
    ),
    h.div.pipe(applySx(styles.panel)).children(
      ...(model.error === ""
        ? []
        : [Alert.view({ title: "Sample error", description: model.error, tone: "danger" }, h)]),
      h.section.pipe(applySx(styles.section)).children(
        h.h2.children("Evidence in context"),
        h.p.children(
          "Schedule bidding, Article 12, pages 1–2 ",
          Citation.view(
            {
              key: "analysis-citation",
              open: model.citationOpen,
              label: 1,
              preview: quote,
              delay: 100,
              onActivate: Message.OpenedQuote(),
              onOpen: () => Message.ChangedCitationOpen({ open: true }),
              onClose: () => Message.ChangedCitationOpen({ open: false }),
            },
            h,
          ),
        ),
        HighlightedText.view(
          {
            text: quote,
            selectedKey: model.selectedKey,
            ranges: [
              {
                key: "quote",
                from: 0,
                to: quote.length,
                label: "Schedule bidding evidence",
                tooltip: "PDF pages 1–2",
                tone: "warning",
                onClick: Message.OpenedQuote(),
              },
              {
                key: "eligibility",
                from: 15,
                to: 27,
                label: "One year of service",
                tooltip: "Eligibility requirement",
                tone: "info",
                onClick: Message.SelectedRange({ key: "eligibility" }),
              },
            ],
          },
          h,
        ),
        h.p
          .pipe(applySx(styles.hint))
          .children(
            `Retained page images: ${model.viewer.cachedPageIndexes.length} / ${model.viewer.maxCachedPages}. This sample has 12 pages.`,
          ),
        Button.view(
          {
            label: "Jump to last page",
            onClick: Message.GotViewerMessage({ message: PdfViewer.goToPage(11) }),
            variant: "outline",
            size: "sm",
          },
          h,
        ),
        h.p
          .attr("data-pdf-selected-text", "true")
          .attr("aria-live", "polite")
          .children(
            model.selectedText === ""
              ? "Select text in the PDF to see it here."
              : `Selected: ${model.selectedText}`,
          ),
      ),
      h.section.pipe(applySx(styles.section)).children(
        h.h2.children("Compare clause wording"),
        h.div.pipe(applySx(styles.controls)).children(
          ...(["inline", "split"] as const).map((mode) =>
            Button.view(
              {
                label: mode === "inline" ? "Inline comparison" : "Side-by-side comparison",
                onClick: Message.ChangedDiffMode({ mode }),
                variant: model.diffMode === mode ? "secondary" : "outline",
                size: "sm",
              },
              h,
            ),
          ),
        ),
        ProseDiff.view({ oldText: quote, newText: revisedQuote, mode: model.diffMode }, h),
      ),
      h.section.pipe(applySx(styles.section)).children(
        h.h2.children("Explore relationships"),
        Button.view(
          {
            label: "Focus Article 12 neighborhood",
            onClick: Message.ShowNeighborhood(),
            variant: "outline",
            size: "sm",
          },
          h,
        ),
        Graph.view(
          {
            model: model.graph,
            document: graphDocument,
            height: 410,
            toParentMessage: (message) => Message.GotGraphMessage({ message }),
          },
          h,
        ),
      ),
      h.p
        .attr("aria-live", "polite")
        .attr("data-analysis-announcement", "true")
        .children(model.announcement),
    ),
  );
