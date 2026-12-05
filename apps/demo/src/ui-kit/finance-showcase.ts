import type { LucideIconData } from "@lucide/icons";
import {
  Bell,
  CalendarDays,
  Check,
  FileText,
  Folder,
  Inbox,
  Plus,
  Settings,
  User,
  X,
} from "@lucide/icons";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  applySx,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Chart,
  Empty,
  Field,
  Icon,
  InputGroup,
  Label,
  Progress,
  Sidebar,
  Slider,
  Switch,
  Textarea,
} from "@foldworks/ui";

import { Message } from "./message";
import type { Model } from "./model";
import { financeStyles as styles } from "./finance-styles";

const button = (
  label: string,
  h: Html.H<Message>,
  variant: "primary" | "outline" | "ghost" = "primary",
) =>
  Button.view(h, {
    label,
    variant,
    sx: styles.pillButton,
    onClick: Message.ClickedAction({ action: label }),
  });

const cardAction = (label: string, h: Html.H<Message>) =>
  Button.view(h, {
    label,
    variant: "outline",
    size: "sm",
    sx: styles.pillButton,
    onClick: Message.ClickedAction({ action: label }),
  });

const iconAction = (label: string, icon: LucideIconData, h: Html.H<Message>) =>
  Button.view(h, {
    icon,
    ariaLabel: label,
    variant: "ghost",
    size: "icon",
    sx: styles.pillButton,
    onClick: Message.ClickedAction({ action: label }),
  });

const contributionHistory = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Contribution History",
    description: "Last 6 months of activity",
    sx: [styles.card, styles.tallCard],
    children: [
      h.div.pipe(applySx(styles.cardStack)).children(
        h.div.pipe(applySx(styles.chartWrap)).children(
          Chart.view(h, {
            ariaLabel: "Monthly contribution history",
            values: [48, 66, 54, 78, 45, 84],
            max: 90,
            sx: styles.chart,
          }),
          h.div
            .pipe(applySx(styles.chartLabels))
            .children(
              ...["Dec", "Jan", "Feb", "Mar", "Apr", "May"].map((month) => h.span.children(month)),
            ),
        ),
        h.div
          .pipe(applySx(styles.statGrid))
          .children(
            h.div
              .pipe(applySx(styles.inset))
              .children(
                h.span.pipe(applySx(styles.insetLabel)).children("Upcoming"),
                h.strong.pipe(applySx(styles.insetValue)).children("May 25, 2024"),
                h.span.pipe(applySx(styles.muted)).children("$1,000 scheduled"),
              ),
            h.div
              .pipe(applySx(styles.inset))
              .children(
                h.span.pipe(applySx(styles.insetLabel)).children("Auto-save plan"),
                h.strong.pipe(applySx(styles.insetValue)).children("Accelerated"),
                h.span.pipe(applySx(styles.muted)).children("Recurring weekly"),
              ),
          ),
        button("View Full Report", h),
      ),
    ],
  });

const payoutThreshold = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Payout Threshold",
    description: "Set the minimum balance required before a payout is triggered.",
    action: [iconAction("Close payout settings", X, h)],
    sx: [styles.card, styles.tallCard],
    children: [
      h.div.pipe(applySx(styles.formStack)).children(
        Field.select(h, {
          id: "showcase-currency",
          label: "Preferred Currency",
          value: "usd",
          options: [
            { value: "usd", label: "USD — United States Dollar" },
            { value: "eur", label: "EUR — Euro" },
            { value: "gbp", label: "GBP — Pound Sterling" },
          ],
        }),
        h.div.pipe(applySx(styles.formGroup)).children(
          h.div
            .pipe(applySx(styles.amountRow))
            .children(
              h.span.pipe(applySx(styles.label)).children("Minimum Payout Amount"),
              h.strong
                .pipe(applySx(styles.amount))
                .children(`$${(model.sliderValue * 100).toLocaleString()}.00`),
            ),
          Slider.view(h, {
            value: model.sliderValue,
            min: 1,
            max: 100,
            ariaLabel: "Minimum payout amount",
            onChange: (value) => Message.ChangedSlider({ value }),
          }),
          h.div
            .pipe(applySx(styles.rangeLabels))
            .children(h.span.children("$50 (MIN)"), h.span.children("$10,000 (MAX)")),
        ),
        h.div.pipe(applySx(styles.formGroup)).children(
          Label.view(h, { for: "showcase-payout-notes", children: ["Notes"] }),
          Textarea.view(h, {
            id: "showcase-payout-notes",
            rows: 3,
            placeholder: "Add any notes for this payout configuration…",
          }),
        ),
        button("Save Threshold", h),
      ),
    ],
  });

const target = (
  label: string,
  amount: string,
  achieved: number,
  balance: string,
  h: Html.H<Message>,
) =>
  h.div
    .pipe(applySx(styles.target))
    .children(
      h.span.pipe(applySx(styles.insetLabel)).children(label),
      h.strong.pipe(applySx(styles.targetAmount)).children(amount),
      Progress.view(h, { value: achieved, ariaLabel: `${label} savings progress` }),
      h.div
        .pipe(applySx(styles.split))
        .children(
          h.span.pipe(applySx(styles.muted)).children(`${achieved}% achieved`),
          h.span.pipe(applySx(styles.value)).children(balance),
        ),
    );

const savingsTargets = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Savings Targets",
    description: "Active milestones for 2024",
    action: [cardAction("New Goal", h)],
    sx: [styles.card, styles.tallCard],
    children: [
      h.div
        .pipe(applySx(styles.cardStack))
        .children(
          target("Retirement", "$420,000", 65, "$273,000", h),
          target("Real Estate", "$85,000", 32, "$27,200", h),
          h.p.pipe(applySx(styles.muted)).children("You have not met your targets for this year."),
        ),
    ],
  });

const buyInvestment = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Buy Investment",
    sx: [styles.card, styles.tallCard],
    children: [
      h.div.pipe(applySx(styles.formStack)).children(
        h.div.pipe(applySx(styles.formGroup)).children(
          Label.view(h, { for: "showcase-investment", children: ["Amount to Invest"] }),
          InputGroup.view(h, {
            prefix: ["$"],
            control: InputGroup.input(h, {
              id: "showcase-investment",
              value: "1,000.00",
              ariaLabel: "Amount to Invest",
            }),
          }),
        ),
        Field.select(h, {
          id: "showcase-order-type",
          label: "Order Type",
          value: "market",
          description: "Market orders execute at the current price.",
          options: [
            { value: "market", label: "Market Order" },
            { value: "limit", label: "Limit Order" },
            { value: "stop", label: "Stop Order" },
          ],
        }),
        h.div
          .pipe(applySx(styles.compactStack))
          .children(
            h.div
              .pipe(applySx(styles.split))
              .children(
                h.span.pipe(applySx(styles.muted)).children("Estimated Shares"),
                h.strong.pipe(applySx(styles.value)).children("1.95"),
              ),
            h.div
              .pipe(applySx(styles.split))
              .children(
                h.span.pipe(applySx(styles.muted)).children("Buying Power"),
                h.strong.pipe(applySx(styles.value)).children("$12,450.00"),
              ),
          ),
        button("Review Order", h),
        h.p
          .pipe(applySx(styles.muted, styles.center))
          .children("Trades are typically executed within minutes during market hours."),
      ),
    ],
  });

const distributeTrack = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    sx: styles.card,
    children: [
      Empty.view(h, {
        title: "Distribute Track",
        description:
          "Upload your first master to start reaching listeners on Spotify, Apple Music, and more.",
        sx: styles.empty,
        media: h.div
          .pipe(applySx(styles.emptyMedia))
          .children(Icon.view(h, { icon: Plus, size: 20 })),
        actions: [
          Button.view(h, {
            label: "Create Release",
            sx: styles.pillButton,
            onClick: Message.ClickedAction({ action: "Create Release" }),
          }),
        ],
      }),
    ],
  });

const claimableBalance = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Claimable Balance",
    sx: styles.card,
    children: [
      h.div
        .pipe(applySx(styles.cardStack))
        .children(
          h.div
            .pipe(applySx(styles.compactStack))
            .children(
              h.strong.pipe(applySx(styles.metric)).children("$0.00"),
              h.div.children(Badge.view(h, { label: "Pending Setup", tone: "warning", dot: true })),
            ),
          h.div
            .pipe(applySx(styles.summary))
            .children(
              h.div
                .pipe(applySx(styles.split))
                .children(
                  h.span.pipe(applySx(styles.muted)).children("Net Royalties"),
                  h.span.pipe(applySx(styles.value)).children("$0.00"),
                ),
              h.div
                .pipe(applySx(styles.split))
                .children(
                  h.span.pipe(applySx(styles.muted)).children("Processing Fee"),
                  h.span.pipe(applySx(styles.value)).children("-$0.00"),
                ),
              h.div.pipe(applySx(styles.summaryRule)),
              h.div
                .pipe(applySx(styles.split))
                .children(
                  h.span.pipe(applySx(styles.muted)).children("Total Ready to Claim"),
                  h.span.pipe(applySx(styles.value)).children("$0.00 USD"),
                ),
            ),
          h.p
            .pipe(applySx(styles.muted))
            .children(
              "Once your bank is connected, balances over $10.00 are automatically eligible for monthly distribution.",
            ),
        ),
    ],
  });

const transactions = [
  ["Blue Bottle Coffee", "Food & Drink", "Today, 10:24 AM", "-$6.50", FileText, false],
  ["Whole Foods Market", "Groceries", "Yesterday", "-$142.30", Folder, false],
  ["Stripe Payout", "Income", "Oct 12", "+$4,200.00", Inbox, true],
  ["Uber Technologies", "Transport", "Oct 11", "-$24.10", CalendarDays, false],
  ["Netflix Subscription", "Entertainment", "Oct 10", "-$19.99", Bell, false],
] as const;

const recentTransactions = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Recent Transactions",
    description: "Your latest account activity.",
    action: [cardAction("View All", h)],
    sx: [styles.card, styles.spanTwo],
    children: [
      h.div
        .pipe(applySx(styles.transactionList))
        .children(
          ...transactions.map(([name, category, date, amount, icon, isPositive], index) =>
            h.div
              .pipe(
                applySx(
                  styles.transaction,
                  index === transactions.length - 1 && styles.transactionLast,
                ),
              )
              .children(
                h.div
                  .pipe(applySx(styles.transactionIcon))
                  .children(Icon.view(h, { icon, size: 15 })),
                h.div
                  .pipe(applySx(styles.compactStack))
                  .children(
                    h.span.pipe(applySx(styles.transactionName)).children(name),
                    h.span.pipe(applySx(styles.transactionMeta)).children(category),
                  ),
                h.span.pipe(applySx(styles.transactionMeta)).children(date),
                h.span
                  .pipe(applySx(styles.transactionAmount, isPositive && styles.transactionPositive))
                  .children(amount),
                iconAction(`More actions for ${name}`, Settings, h),
              ),
          ),
        ),
    ],
  });

const qrRows = [
  "111111101010111",
  "100000101110101",
  "101110101001101",
  "101110100111101",
  "101110101010101",
  "100000100100001",
  "111111101010111",
  "000000001110000",
  "101101111011101",
  "011010001010010",
  "110111101111011",
  "100010001001110",
  "111011101110101",
  "101000101011010",
  "111111101101111",
] as const;

const qrCard = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Quick Pay",
    description: "Scan to send or request funds.",
    sx: styles.card,
    children: [
      h.div.pipe(applySx(styles.cardStack)).children(
        h.div.pipe(applySx(styles.qrFrame)).children(
          h.div
            .pipe(applySx(styles.qr))
            .attr("role", "img")
            .attr("aria-label", "Quick Pay code")
            .children(
              ...qrRows.flatMap((row) =>
                [...row].map((cell) =>
                  h.span.pipe(applySx(styles.qrCell, cell === "1" && styles.qrCellOn)),
                ),
              ),
            ),
        ),
        h.p.pipe(applySx(styles.muted, styles.center)).children("@northstar-studio"),
      ),
    ],
  });

const preferences = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Preferences",
    description: "Manage your account settings and notifications.",
    action: [iconAction("Close preferences", X, h)],
    sx: styles.card,
    children: [
      h.div.pipe(applySx(styles.formStack)).children(
        Switch.view(h, {
          id: "showcase-product-updates",
          label: "Product updates",
          description: "Monthly account summary",
          isChecked: model.receivesUpdates,
          onToggle: (isChecked) => Message.ToggledUpdates({ isChecked }),
        }),
        Switch.view(h, {
          id: "showcase-security-alerts",
          label: "Security alerts",
          description: "New sign-ins and changes",
          isChecked: model.securityAlerts,
          onToggle: (isChecked) => Message.ToggledSecurityAlerts({ isChecked }),
        }),
      ),
    ],
  });

const navigationSamples = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Navigation",
    description: "Compact application wayfinding.",
    sx: [styles.card, styles.spanTwo],
    children: [
      h.div.pipe(applySx(styles.cardStack)).children(
        h.div.pipe(applySx(styles.navPair)).children(
          Sidebar.view(h, {
            ariaLabel: "Overview navigation",
            sx: styles.miniSidebar,
            groups: [
              {
                label: "Overview",
                items: [
                  {
                    label: "Dashboard",
                    href: "#dashboard",
                    isCurrent: true,
                    media: Icon.view(h, { icon: Inbox, size: 14 }),
                  },
                  {
                    label: "Transactions",
                    href: "#transactions",
                    media: Icon.view(h, { icon: FileText, size: 14 }),
                  },
                  {
                    label: "Analytics",
                    href: "#analytics",
                    media: Icon.view(h, { icon: CalendarDays, size: 14 }),
                  },
                ],
              },
            ],
          }),
          Sidebar.view(h, {
            ariaLabel: "Account navigation",
            sx: styles.miniSidebar,
            groups: [
              {
                label: "Account",
                items: [
                  {
                    label: "Profile",
                    href: "#profile",
                    media: Icon.view(h, { icon: User, size: 14 }),
                  },
                  {
                    label: "Billing",
                    href: "#billing",
                    isCurrent: true,
                    media: Icon.view(h, { icon: Folder, size: 14 }),
                  },
                  {
                    label: "Security",
                    href: "#security",
                    media: Icon.view(h, { icon: Settings, size: 14 }),
                  },
                ],
              },
            ],
          }),
        ),
        h.div.pipe(applySx(styles.breadcrumbPanel)).children(
          Breadcrumb.view(h, {
            items: [
              { label: "Home", href: "#home" },
              { label: "Finance", href: "#finance" },
            ],
            current: "Payments",
            separator: "›",
          }),
          h.div
            .pipe(applySx(styles.split))
            .children(
              h.div
                .pipe(applySx(styles.compactStack))
                .children(
                  h.strong.pipe(applySx(styles.value)).children("Change transfer limit"),
                  h.span.pipe(applySx(styles.muted)).children("Manage daily and monthly limits"),
                ),
              iconAction("Open transfer limits", Settings, h),
            ),
        ),
      ),
    ],
  });

const portfolioSummary = (h: Html.H<Message>): View.Content<Message> =>
  h.div.pipe(applySx(styles.spanTwo, styles.miniCards)).children(
    Card.view(h, {
      title: "Card Balance",
      sx: styles.card,
      children: [
        h.div
          .pipe(applySx(styles.compactStack))
          .children(
            h.strong.pipe(applySx(styles.miniMetric)).children("US$12.94"),
            h.span.pipe(applySx(styles.muted)).children("US$11,337.06 Available"),
          ),
      ],
    }),
    Card.view(h, {
      title: "Yearly Activity",
      sx: styles.card,
      children: [
        h.div.pipe(applySx(styles.chartWrap)).children(
          Chart.view(h, {
            ariaLabel: "Yearly account activity",
            values: [28, 40, 31, 44, 35, 38, 50],
            max: 55,
            sx: styles.miniChart,
          }),
          h.div
            .pipe(applySx(styles.miniChartLabels))
            .children(
              ...["J", "F", "M", "A", "M", "J", "J"].map((month) => h.span.children(month)),
            ),
        ),
      ],
    }),
  );

const accountAccess = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Account Access",
    description: "Update your credentials or review account status.",
    sx: styles.card,
    children: [
      h.div.pipe(applySx(styles.formStack)).children(
        Field.input(h, {
          id: "showcase-account-email",
          label: "Email Address",
          value: "artist@studio.inc",
          type: "email",
        }),
        Field.input(h, {
          id: "showcase-password",
          label: "Current Password",
          value: "••••••••••••",
          type: "password",
        }),
        Button.view(h, {
          label: "Update Security",
          icon: Check,
          sx: styles.pillButton,
          onClick: Message.ClickedAction({ action: "Update Security" }),
        }),
        h.div
          .pipe(applySx(styles.dangerZone))
          .children(
            h.span.pipe(applySx(styles.dangerIcon)).children(Icon.view(h, { icon: X, size: 16 })),
            h.div
              .pipe(applySx(styles.compactStack))
              .children(
                h.strong.pipe(applySx(styles.value)).children("Danger Zone"),
                h.span.pipe(applySx(styles.muted)).children("Archive account and remove access."),
              ),
          ),
      ),
    ],
  });

const transferFunds = (h: Html.H<Message>): View.Content<Message> =>
  Card.view(h, {
    title: "Transfer Funds",
    description: "Move money between your connected accounts.",
    sx: styles.card,
    children: [
      h.div.pipe(applySx(styles.formStack)).children(
        h.div.pipe(applySx(styles.formGroup)).children(
          Label.view(h, { for: "showcase-transfer", children: ["Amount to Transfer"] }),
          InputGroup.view(h, {
            prefix: ["$"],
            control: InputGroup.input(h, {
              id: "showcase-transfer",
              value: "1,200.00",
              ariaLabel: "Amount to Transfer",
            }),
          }),
        ),
        Field.select(h, {
          id: "showcase-from-account",
          label: "From Account",
          value: "checking",
          options: [{ value: "checking", label: "Main Checking (••8402) — $8,410" }],
        }),
        Field.select(h, {
          id: "showcase-to-account",
          label: "To Account",
          value: "savings",
          options: [{ value: "savings", label: "High Yield Savings (••2198)" }],
        }),
        button("Continue Transfer", h),
      ),
    ],
  });

export const financeShowcase = (model: Model, h: Html.H<Message>): View.Content<Message> =>
  h.div
    .pipe(applySx(styles.board))
    .attr("data-financial-showcase", "true")
    .children(
      contributionHistory(h),
      payoutThreshold(model, h),
      savingsTargets(h),
      buyInvestment(h),
      distributeTrack(h),
      claimableBalance(h),
      recentTransactions(h),
      qrCard(h),
      preferences(model, h),
      accountAccess(h),
      transferFunds(h),
      navigationSamples(h),
      portfolioSummary(h),
    );
