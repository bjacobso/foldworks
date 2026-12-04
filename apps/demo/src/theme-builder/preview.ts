import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import {
  Activity,
  ArrowUpRight,
  Bell,
  CircleHelp,
  CreditCard,
  LayoutDashboard,
  Plus,
  Settings,
  Users,
  Zap,
} from "@lucide/icons";
import {
  Alert,
  applySx,
  Avatar,
  Badge,
  Button,
  Card,
  Chart,
  Checkbox,
  Field,
  Icon,
  Popover,
  Sidebar,
  Stat,
  Switch,
  Table,
} from "@foldworks/ui";
import { Message } from "./message";
import type { Model } from "./model";
import type { Mode, Tokens } from "./contract";
import { styles } from "./styles";

export const preview = (
  model: Model,
  mode: Mode,
  tokens: Tokens,
  h: Html.H<Message>,
): View.Content<Message> => {
  const action = (value: string) => Message.PreviewAction({ value });
  const button = (
    label: string,
    variant: "primary" | "secondary" | "outline" | "danger" | "ghost" = "primary",
  ) => Button.view({ label, variant, size: "sm", onClick: action(label) }, h);
  const invoices = [
    ["INV-1042", "Linear", "Pro plan", "Paid", "$240.00"],
    ["INV-1041", "Vercel", "Team plan", "Pending", "$180.00"],
    ["INV-1040", "Figma", "Pro plan", "Paid", "$320.00"],
  ] as const;
  return h.div
    .pipe(applySx(styles.frame))
    .attr("data-theme", "custom")
    .attr("data-mode", mode)
    .attr("data-theme-preview", mode)
    .style({
      ...Object.fromEntries(Object.entries(tokens).map(([name, value]) => [`--${name}`, value])),
      colorScheme: mode,
    })
    .children(
      h.div.pipe(applySx(styles.frameBar)).children(
        h.div
          .pipe(applySx(styles.dots))
          .attr("aria-hidden", "true")
          .children(...[0, 1, 2].map(() => h.span.pipe(applySx(styles.dot)))),
        h.span.children("acme.app / overview"),
        h.span.children(mode === "light" ? "Light" : "Dark"),
      ),
      h.div.pipe(applySx(styles.product)).children(
        Sidebar.view(
          {
            ariaLabel: `${mode} preview navigation`,
            sx: styles.sidebar,
            header: [
              h.div
                .pipe(applySx(styles.brand))
                .children(
                  h.span
                    .pipe(applySx(styles.brandIcon))
                    .children(Icon.view({ icon: Zap, size: 15 }, h)),
                  "Acme",
                ),
              Badge.view({ label: "Pro workspace", tone: "muted" }, h),
            ],
            groups: [
              {
                label: "Workspace",
                items: [
                  {
                    label: "Overview",
                    media: Icon.view({ icon: LayoutDashboard, size: 14 }, h),
                    isCurrent: true,
                    onClick: action("Overview"),
                  },
                  {
                    label: "Customers",
                    media: Icon.view({ icon: Users, size: 14 }, h),
                    count: 24,
                    onClick: action("Customers"),
                  },
                  {
                    label: "Transactions",
                    media: Icon.view({ icon: CreditCard, size: 14 }, h),
                    onClick: action("Transactions"),
                  },
                  {
                    label: "Activity",
                    media: Icon.view({ icon: Activity, size: 14 }, h),
                    onClick: action("Activity"),
                  },
                ],
              },
              {
                label: "Manage",
                items: [
                  {
                    label: "Settings",
                    media: Icon.view({ icon: Settings, size: 14 }, h),
                    onClick: action("Settings"),
                  },
                  {
                    label: "Help & support",
                    media: Icon.view({ icon: CircleHelp, size: 14 }, h),
                    onClick: action("Help & support"),
                  },
                ],
              },
            ],
            footer: [
              h.div
                .pipe(applySx(styles.sidebarFooter))
                .children(
                  h.div
                    .pipe(applySx(styles.avatarRow))
                    .children(
                      Avatar.view({ alt: "Alex Morgan", fallback: "AM", size: "sm" }, h),
                      h.div.children(
                        h.strong.children("Alex Morgan"),
                        h.p.pipe(applySx(styles.hint)).children("Workspace owner"),
                      ),
                    ),
                ),
            ],
          },
          h,
        ),
        h.div.pipe(applySx(styles.dashboard)).children(
          h.div.pipe(applySx(styles.split)).children(
            h.div.children(
              h.p.pipe(applySx(styles.eyebrow)).children("Your workspace, at a glance"),
              h.h2.pipe(applySx(styles.productTitle)).children("Overview"),
            ),
            h.div.pipe(applySx(styles.productHeader)).children(
              Popover.view(
                {
                  id: `${mode}-notifications`,
                  sx: styles.popover,
                  trigger: [Icon.view({ icon: Bell, size: 13 }, h), " Notifications"],
                  isOpen: model.popoverOpen,
                  onOpenChange: (value) => Message.ToggledPopover({ value }),
                  ariaLabel: `${mode} workspace notifications`,
                  content: [
                    h.div
                      .pipe(applySx(styles.popoverContent))
                      .children(
                        h.strong.children("Looking good, Alex"),
                        h.span
                          .pipe(applySx(styles.hint))
                          .children("Your workspace is ready for the next big thing."),
                        Badge.view({ label: "All systems operational", tone: "success" }, h),
                      ),
                  ],
                },
                h,
              ),
              Button.view(
                {
                  label: "New invoice",
                  icon: Plus,
                  size: "sm",
                  onClick: action("New invoice"),
                },
                h,
              ),
            ),
          ),
          h.div.pipe(applySx(styles.stats)).children(
            ...[
              ["Total revenue", "$24,580", "12.8%"],
              ["Active customers", "1,284", "8.2%"],
              ["Conversion rate", "4.6%", "2.1%"],
            ].map(([label, value, delta]) =>
              Card.view(
                {
                  sx: styles.statCard,
                  slotProps: { content: { sx: styles.statContent } },
                  children: [
                    Stat.view(
                      {
                        label: label!,
                        value: value!,
                        variant: "plain",
                        size: "sm",
                        delta: { value: delta!, trend: "up", label: "this month" },
                        slotProps: { value: { sx: styles.statValue } },
                      },
                      h,
                    ),
                  ],
                },
                h,
              ),
            ),
          ),
          h.div.pipe(applySx(styles.middle)).children(
            Card.view(
              {
                title: "Revenue",
                description: "A little growth, every month.",
                sx: styles.card,
                action: [Badge.view({ label: "Last 6 months", tone: "muted" }, h)],
                children: [
                  Chart.view(
                    {
                      ariaLabel: "Monthly revenue by channel",
                      values: [34, 52, 43, 68, 60, 86, 74, 94, 82, 108],
                      max: 115,
                      sx: styles.chart,
                    },
                    h,
                  ),
                  h.div
                    .pipe(applySx(styles.chartLabels))
                    .children(
                      ...["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((label) =>
                        h.span.children(label),
                      ),
                    ),
                  h.div
                    .pipe(applySx(styles.chartLegend))
                    .children(
                      ...["Subscriptions", "Services", "Partners", "Add-ons", "Other"].map(
                        (label, index) =>
                          h.span.children(
                            h.span
                              .pipe(applySx(styles.legendDot))
                              .style({ backgroundColor: `var(--chart-${index + 1})` }),
                            label,
                          ),
                      ),
                    ),
                  h.div
                    .pipe(applySx(styles.reviewRow))
                    .children(
                      h.span.pipe(applySx(styles.hint)).children("Monthly target"),
                      Badge.view({ label: "On track", tone: "success" }, h),
                    ),
                  Alert.view(
                    {
                      title: "You're all caught up",
                      description: "Your latest payouts have arrived.",
                      sx: styles.notice,
                      children: [],
                    },
                    h,
                  ),
                ],
              },
              h,
            ),
            Card.view(
              {
                title: "Workspace settings",
                description: "Make this space your own.",
                sx: styles.card,
                children: [
                  h.div.pipe(applySx(styles.stack)).children(
                    Field.input(
                      {
                        id: `${mode}-workspace`,
                        label: "Workspace name",
                        value: model.projectName,
                        onInput: (value) => Message.ChangedProjectName({ value }),
                      },
                      h,
                    ),
                    Field.select(
                      {
                        id: `${mode}-currency`,
                        label: "Billing currency",
                        value: model.currency,
                        options: [
                          { value: "usd", label: "USD · US Dollar" },
                          { value: "eur", label: "EUR · Euro" },
                          { value: "gbp", label: "GBP · British Pound" },
                        ],
                        onChange: (value) => Message.ChangedCurrency({ value }),
                      },
                      h,
                    ),
                    Switch.view(
                      {
                        id: `${mode}-updates`,
                        label: "Email notifications",
                        isChecked: model.updates,
                        onToggle: (value) => Message.ToggledUpdates({ value }),
                      },
                      h,
                    ),
                    Checkbox.view(
                      {
                        id: `${mode}-approved`,
                        label: "Include tax on invoices",
                        isChecked: model.approved,
                        onToggle: (value) => Message.ToggledApproved({ value }),
                      },
                      h,
                    ),
                    h.div
                      .pipe(applySx(styles.row))
                      .children(
                        button("Save changes"),
                        button("Cancel", "secondary"),
                        button("Preview", "outline"),
                        button("Delete", "danger"),
                      ),
                  ),
                ],
              },
              h,
            ),
          ),
          Card.view(
            {
              title: "Recent invoices",
              description: "A good month for good work.",
              sx: styles.card,
              flush: true,
              action: [button("View all", "ghost")],
              children: [
                h.div.pipe(applySx(styles.table)).children(
                  Table.view(
                    {
                      caption: "Recent customer invoices",
                      slotProps: { caption: { sx: styles.tableCaption } },
                      rowHeaders: true,
                      columns: ["Invoice", "Customer", "Status", { label: "Amount", align: "end" }],
                      rows: invoices.map(([id, name, plan, status, amount]) => ({
                        key: id,
                        cells: [
                          id,
                          h.div.children(
                            h.strong.children(name),
                            h.p.pipe(applySx(styles.hint)).children(plan),
                          ),
                          Badge.view(
                            {
                              label: status,
                              tone: status === "Paid" ? "success" : "warning",
                            },
                            h,
                          ),
                          amount,
                        ],
                        isSelected: model.selectedRow === id,
                        onClick: Message.SelectedRow({ value: id }),
                        ariaLabel: `Select ${id}`,
                      })),
                    },
                    h,
                  ),
                ),
              ],
            },
            h,
          ),
          h.div.pipe(applySx(styles.split)).children(
            Button.view(
              {
                label: "View reports",
                variant: "ghost",
                size: "sm",
                icon: ArrowUpRight,
                onClick: action("View reports"),
              },
              h,
            ),
          ),
        ),
      ),
    );
};
