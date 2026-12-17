import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Button,
} from "@mui/material";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import PeopleOutlineRoundedIcon from "@mui/icons-material/PeopleOutlineRounded";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import CloudSyncOutlinedIcon from "@mui/icons-material/CloudSyncOutlined";
import SpeedOutlinedIcon from "@mui/icons-material/SpeedOutlined";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import LabelOutlinedIcon from "@mui/icons-material/LabelOutlined";
import { Navbar } from "../components/Navbar.jsx";
import { HeroMigrationCard } from "../components/HeroMigrationCard.jsx";
import { AuthModal } from "../components/AuthModal.jsx";
import { Logo } from "../components/Logo.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const STEPS = [
  {
    number: "01",
    title: "Create & Verify Your Account",
    description:
      "Sign up right from the quick card and verify your email with a 6-digit OTP. Log in anytime with Password or Email OTP.",
  },
  {
    number: "02",
    title: "Connect Outlook & Google",
    description:
      "Authorize Microsoft Outlook (read-only) and Google Workspace via OAuth 2.0 — no passwords ever shared.",
  },
  {
    number: "03",
    title: "Filter & Migrate Live",
    description:
      "Pick Emails, Contacts, or Calendar Events, filter by date range or Outlook folders, and watch real-time progress with Stop, Retry Failed, and zero duplicates.",
  },
];

const SECURITY_FEATURES = [
  {
    icon: LockOutlinedIcon,
    title: "Encrypted OAuth & Transit",
    description:
      "OAuth tokens are encrypted at rest with AES-256-GCM, and all transfers stream over HTTPS directly between Microsoft Graph and Google APIs.",
  },
  {
    icon: VerifiedUserOutlinedIcon,
    title: "Zero Data Storage Policy",
    description:
      "MigrateX streams directly from Outlook to Google Workspace — storing only item IDs for deduplication, never email bodies, contacts, or events.",
  },
  {
    icon: CloudSyncOutlinedIcon,
    title: "Smart Deduplication & Retry",
    description:
      "Re-run or widen your date range anytime. Already-migrated items are skipped automatically, and failed items can be retried in one click.",
  },
  {
    icon: SpeedOutlinedIcon,
    title: "Background Queue & Live SSE",
    description:
      "Powered by a Redis/BullMQ worker queue with real-time Server-Sent Events progress and graceful Stop without disturbing your Outlook mailbox.",
  },
];

const FAQS = [
  {
    question: "What exact data does MigrateX migrate?",
    answer:
      "MigrateX migrates the three core communication workloads from Outlook to Google Workspace, one workload at a time: Emails (with folders, attachments, read status & importance), Contacts (names, emails, phones, addresses, companies, birthdays & notes), and Calendar Events (single & recurring series, attendees, locations & time zones).",
  },
  {
    question: "Can I migrate only a specific date range or certain folders?",
    answer:
      "Yes. Before starting an Email or Calendar migration, you can filter by presets (Last 30 Days, Last 6 Months, Last 1 Year, Upcoming) or custom From/To dates, select specific Outlook folders (or exclude Spam & Trash), and preview the exact matching item count without downloading content.",
  },
  {
    question: "Will my Outlook folders be preserved in Gmail?",
    answer:
      "Yes. System folders (Inbox, Sent Items, Drafts, Deleted Items, Junk Email) map to their matching Gmail system labels, and custom Outlook folders are automatically created as matching Gmail labels while preserving original dates, read/unread flags, and attachments (up to Gmail's 35 MB limit).",
  },
  {
    question: "Does MigrateX modify or delete my Outlook data?",
    answer:
      "Never. MigrateX requests strictly read-only Microsoft Graph scopes (Mail.Read, Contacts.Read, Calendars.Read) and writes only to Google Workspace. Your Outlook mailbox stays completely untouched, and disconnecting Google revokes its OAuth token.",
  },
  {
    question: "How is my MigrateX account secured?",
    answer:
      "Every MigrateX account requires 6-digit email OTP verification before activation, uses rotating JWT access/refresh tokens with HTTP-only cookies and in-memory access tokens, rate-limited auth/OTP endpoints, and supports both Password and Passwordless Email OTP login.",
  },
];

export function LandingPage({ initialAuthMode = null }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [authModalOpen, setAuthModalOpen] = useState(
    Boolean(initialAuthMode) && !isAuthenticated
  );
  const [authMode, setAuthMode] = useState(initialAuthMode || "login");

  useEffect(() => {
    if (initialAuthMode && !isAuthenticated) {
      setAuthMode(initialAuthMode);
      setAuthModalOpen(true);
    }
  }, [initialAuthMode, isAuthenticated]);

  const openAuthCard = (mode = "login") => {
    if (isAuthenticated) {
      navigate("/dashboard");
      return;
    }
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const closeAuthCard = () => {
    setAuthModalOpen(false);
    if (location.pathname !== "/") {
      navigate("/", { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-[#fffbf5] text-[#111827]">
      <Navbar onOpenAuth={openAuthCard} />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden pt-12 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
        {/* Soft sunlit warm cream/peach/amber radial background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -left-24 h-[520px] w-[520px] rounded-full bg-[#fde4bc]/55 blur-[120px]" />
          <div className="absolute top-1/3 right-0 h-[480px] w-[480px] rounded-full bg-[#ffecd1]/65 blur-[120px]" />
          <div className="absolute -bottom-24 left-1/3 h-[380px] w-[520px] rounded-full bg-[#fce5c5]/50 blur-[110px]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left column */}
            <div className="text-center lg:col-span-6 lg:text-left">
              {/* Warm pill badge */}
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#edd5b3] bg-[#fbf0dc]/90 px-4 py-1.5 text-xs font-semibold text-[#78350f] shadow-xs sm:text-[13px]">
                <AutoAwesomeRoundedIcon sx={{ fontSize: 15, color: "#b45309" }} />
                <span>Outlook → Google Workspace • Instant Migration</span>
              </div>

              <h1 className="text-4xl font-bold tracking-tight text-[#111827] sm:text-5xl lg:text-[3.85rem] lg:leading-[1.08]">
                Outlook to
                <br />
                <span className="bg-gradient-to-r from-[#ea580c] via-[#f27405] to-[#f59e0b] bg-clip-text text-transparent">
                  Google Workspace
                </span>
                <br />
                in One Click.
              </h1>

              <p className="mx-auto mt-6 max-w-lg text-base leading-relaxed text-[#4b5563] sm:text-[18px] lg:mx-0">
                The fastest, most secure way to migrate your{" "}
                <span className="font-semibold text-[#111827]">Emails</span>,{" "}
                <span className="font-semibold text-[#111827]">Contacts</span>, and{" "}
                <span className="font-semibold text-[#111827]">Calendar Events</span>{" "}
                with zero friction.
              </p>

              {/* Primary CTA Button */}
              <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row lg:justify-start">
                <Button
                  onClick={() => openAuthCard("signup")}
                  variant="contained"
                  size="large"
                  endIcon={<ArrowForwardRoundedIcon />}
                  sx={{
                    width: { xs: "100%", sm: "auto" },
                    px: 4,
                    py: 1.6,
                    fontSize: "1.02rem",
                    borderRadius: "14px",
                    background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                    boxShadow:
                      "0 14px 32px -8px rgba(234, 88, 12, 0.5), inset 0 1px 0 rgba(255,255,255,0.35)",
                    "&:hover": {
                      background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                      boxShadow: "0 16px 34px -8px rgba(234, 88, 12, 0.6)",
                    },
                  }}
                >
                  {isAuthenticated ? "Open Dashboard" : "Start Free Migration"}
                </Button>
              </div>

              {/* Clean trust row matching mockup */}
              <div className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-[#6b7280] sm:text-[13px] lg:justify-start">
                <span className="inline-flex items-center gap-1.5">
                  <CheckRoundedIcon sx={{ fontSize: 15, color: "#b45309" }} />
                  Date &amp; folder filters
                </span>
                <span className="text-[#d6c2a5]">•</span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckRoundedIcon sx={{ fontSize: 15, color: "#b45309" }} />
                  Read-only Outlook access
                </span>
                <span className="text-[#d6c2a5]">•</span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckRoundedIcon sx={{ fontSize: 15, color: "#b45309" }} />
                  Zero content stored
                </span>
              </div>
            </div>

            {/* Right column — Live Migration Preview Card */}
            <div className="lg:col-span-6">
              <HeroMigrationCard />
            </div>
          </div>
        </div>
      </section>

      {/* ASYMMETRIC BENTO GRID: WHAT MIGRATES */}
      <section
        id="what-migrates"
        className="border-t border-[#f0e4d4] bg-[#fffdf9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#ea580c]">
              Focused Migration Scope
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
              Built Exclusively for Emails, Contacts &amp; Calendar
            </h2>
            <p className="mt-4 text-base text-[#4b5563] sm:text-lg">
              No bloated file-drive overhead. MigrateX focuses 100% on the three
              communication workloads your team relies on every day.
            </p>
          </div>

          <div className="mt-14 grid gap-6 lg:grid-cols-12">
            {/* Featured Wide Card: Emails */}
            <div className="flex flex-col justify-between rounded-[24px] border border-[#efe2d0] bg-gradient-to-br from-[#fff7eb] via-[#fffdf9] to-white p-7 shadow-sm transition-all hover:shadow-xl hover:shadow-orange-900/5 lg:col-span-7">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ea580c] to-[#f59e0b] text-white shadow-md shadow-orange-500/25">
                    <MailOutlineRoundedIcon />
                  </div>
                  <span className="rounded-full border border-[#edd5b3] bg-[#fff5e6] px-3.5 py-1 text-xs font-semibold text-[#92400e]">
                    Outlook Mail → Gmail
                  </span>
                </div>

                <h3 className="mt-6 text-2xl font-bold text-[#111827]">
                  Emails, Folders &amp; Attachments
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4b5563] sm:text-base">
                  Every Outlook folder maps cleanly into matching Gmail labels while
                  preserving original dates, headers, HTML/text bodies, attachments,
                  read/unread flags, and high-importance tags — with date range &amp;
                  folder selection.
                </p>
              </div>

              {/* Visual Folder -> Label Mapping Preview */}
              <div className="mt-7 rounded-2xl border border-[#efe2d0] bg-white p-4">
                <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.1em] text-[#9ca3af]">
                  Automatic Folder → Label Mapping
                </p>
                <div className="space-y-2.5">
                  {[
                    { from: "Inbox / Clients", to: "Label: Inbox/Clients", count: "4,120" },
                    { from: "Inbox / Finance", to: "Label: Inbox/Finance", count: "1,890" },
                    { from: "Sent Items", to: "Gmail Sent", count: "8,270" },
                  ].map((row) => (
                    <div
                      key={row.from}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fffaf2] px-3.5 py-2.5 text-xs border border-[#f5eadc]"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#374151]">
                        <FolderOutlinedIcon sx={{ fontSize: 16, color: "#ea580c" }} />
                        {row.from}
                      </span>
                      <ArrowForwardRoundedIcon sx={{ fontSize: 14, color: "#d6c2a5" }} />
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#b45309]">
                        <LabelOutlinedIcon sx={{ fontSize: 16, color: "#f59e0b" }} />
                        {row.to}
                      </span>
                      <span className="font-mono text-[11px] text-[#9ca3af]">
                        {row.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Stack: Contacts & Calendar Events */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              <div className="flex-1 rounded-[24px] border border-[#efe2d0] bg-white p-7 shadow-sm transition-all hover:shadow-xl hover:shadow-orange-900/5">
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#f5dfc2] bg-[#fff5e6] text-[#ea580c]">
                    <PeopleOutlineRoundedIcon fontSize="small" />
                  </div>
                  <span className="rounded-full border border-[#edd5b3] bg-[#fffaf2] px-3 py-1 text-[11px] font-semibold text-[#92400e]">
                    People → Contacts
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#111827]">
                  Contacts &amp; Address Details
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
                  Transfer names, emails, mobile/work/home phones, company titles,
                  addresses, birthdays, websites, and notes straight into Google
                  Contacts without duplicates.
                </p>
              </div>

              <div className="flex-1 rounded-[24px] border border-[#efe2d0] bg-white p-7 shadow-sm transition-all hover:shadow-xl hover:shadow-orange-900/5">
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#f5dfc2] bg-[#fff5e6] text-[#d97706]">
                    <CalendarTodayOutlinedIcon fontSize="small" />
                  </div>
                  <span className="rounded-full border border-[#edd5b3] bg-[#fffaf2] px-3 py-1 text-[11px] font-semibold text-[#92400e]">
                    Outlook → GCal
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[#111827]">
                  Calendar Events &amp; Recurring Meetings
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
                  Keep single &amp; recurring series, all-day events, attendees,
                  Windows-to-IANA time zones, locations, and descriptions accurately
                  migrated — with optional date range filtering.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* COMPARISON SECTION */}
      <section className="border-t border-[#f0e4d4] bg-[#fffbf5] py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#ea580c]">
              Why MigrateX
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
              Skip Manual PST Exports Forever
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            <div className="rounded-[24px] border border-[#efe2d0] bg-white p-7">
              <span className="inline-block rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">
                The Old Manual Way
              </span>
              <h3 className="mt-4 text-xl font-bold text-[#111827]">
                PST Files, Broken Threads &amp; Downtime
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-[#4b5563]">
                {[
                  "Exporting gigabytes of PST/CSV files locally on every laptop",
                  "Broken Outlook folder hierarchies and missing attachments",
                  "Duplicate contacts and corrupted recurring calendar invites",
                  "Hours of lost productivity waiting for manual imports",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CancelOutlinedIcon
                      sx={{ fontSize: 18, mt: "1px", color: "#e11d48" }}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[24px] border-2 border-[#f5c78e] bg-gradient-to-br from-[#fff7eb] via-white to-[#fffaf2] p-7 shadow-lg shadow-orange-900/5">
              <span className="inline-block rounded-full border border-[#f5c78e] bg-[#fff0d9] px-3 py-1 text-xs font-bold text-[#b45309]">
                The MigrateX Way
              </span>
              <h3 className="mt-4 text-xl font-bold text-[#111827]">
                Direct Cloud-to-Cloud Precision
              </h3>
              <ul className="mt-5 space-y-3 text-sm text-[#374151]">
                {[
                  "100% cloud-streamed directly between Microsoft & Google APIs",
                  "Exact folder-to-Gmail-label mapping with full attachments",
                  "Smart deduplication for contacts, emails & recurring events",
                  "Zero downtime — your team keeps working throughout the sync",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckRoundedIcon
                      sx={{ fontSize: 18, mt: "1px", color: "#ea580c" }}
                    />
                    <span className="font-medium">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section
        id="how-it-works"
        className="border-t border-[#f0e4d4] bg-[#fffdf9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#ea580c]">
              3-Step Workflow
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
              From Outlook to Google Workspace in Minutes
            </h2>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-[24px] border border-[#efe2d0] bg-[#fffaf2] p-7 transition-all hover:-translate-y-1 hover:border-[#f5c78e] hover:bg-white hover:shadow-lg hover:shadow-orange-900/5"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ea580c] to-[#f59e0b] font-mono text-sm font-bold text-white shadow-md shadow-orange-500/25">
                  {step.number}
                </span>
                <h3 className="mt-5 text-lg font-bold text-[#111827]">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4b5563]">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECURITY SECTION */}
      <section
        id="security"
        className="border-t border-[#f0e4d4] bg-[#fffbf5] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#ea580c]">
                Security First
              </span>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
                Built for Privacy, Speed, and Total Peace of Mind
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#4b5563]">
                Every migration streams over HTTPS with AES-256-GCM encrypted OAuth
                tokens, read-only Outlook access, OTP-verified accounts, and zero
                server-side content retention.
              </p>
              <div className="mt-7">
                <Button
                  onClick={() => openAuthCard("signup")}
                  variant="contained"
                  endIcon={<ArrowForwardRoundedIcon />}
                  sx={{
                    background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                    boxShadow: "0 10px 24px -6px rgba(234, 88, 12, 0.45)",
                    "&:hover": {
                      background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                    },
                  }}
                >
                  Create Your Verified Account
                </Button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
              {SECURITY_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-[20px] border border-[#efe2d0] bg-white p-6 transition-all hover:border-[#f5c78e] hover:shadow-md hover:shadow-orange-900/5"
                  >
                    <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#f5dfc2] bg-[#fff5e6] text-[#ea580c]">
                      <Icon />
                    </div>
                    <h3 className="text-base font-bold text-[#111827]">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ SECTION */}
      <section
        id="faq"
        className="border-t border-[#f0e4d4] bg-[#fffdf9] py-20 sm:py-24"
      >
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#ea580c]">
              FAQ
            </span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {FAQS.map((faq, idx) => (
              <Accordion
                key={faq.question}
                defaultExpanded={idx === 0}
                disableGutters
                elevation={0}
                sx={{
                  bgcolor: "#fffaf2",
                  border: "1px solid #efe2d0",
                  borderRadius: "16px !important",
                  overflow: "hidden",
                  "&:before": { display: "none" },
                }}
              >
                <AccordionSummary
                  expandIcon={<ExpandMoreRoundedIcon sx={{ color: "#ea580c" }} />}
                  sx={{ px: 3, py: 1 }}
                >
                  <span className="text-sm font-bold text-[#111827] sm:text-base">
                    {faq.question}
                  </span>
                </AccordionSummary>
                <AccordionDetails sx={{ px: 3, pb: 3, pt: 0 }}>
                  <p className="text-sm leading-relaxed text-[#4b5563]">
                    {faq.answer}
                  </p>
                </AccordionDetails>
              </Accordion>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="bg-[#fffdf9] pb-20 sm:pb-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#ea580c] via-[#f27405] to-[#f59e0b] p-8 text-center text-white shadow-2xl shadow-orange-500/25 sm:p-14">
            <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-200/25 blur-3xl" />

            <div className="relative">
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Ready to Move to Google Workspace?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base text-orange-50 sm:text-lg">
                Sign up in seconds and migrate your Outlook Emails, Contacts, and
                Calendar Events in one click.
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
                <Button
                  onClick={() => openAuthCard("signup")}
                  variant="contained"
                  size="large"
                  endIcon={<ArrowForwardRoundedIcon />}
                  sx={{
                    width: { xs: "100%", sm: "auto" },
                    px: 4,
                    py: 1.5,
                    bgcolor: "#ffffff",
                    color: "#c2410c",
                    "&:hover": { bgcolor: "#fff7ed" },
                  }}
                >
                  {isAuthenticated ? "Open Dashboard" : "Start Free Migration"}
                </Button>
                {!isAuthenticated && (
                  <Button
                    onClick={() => openAuthCard("login")}
                    variant="outlined"
                    size="large"
                    sx={{
                      width: { xs: "100%", sm: "auto" },
                      px: 4,
                      py: 1.5,
                      borderColor: "rgba(255, 255, 255, 0.6)",
                      color: "#ffffff",
                      "&:hover": {
                        borderColor: "#ffffff",
                        bgcolor: "rgba(255, 255, 255, 0.12)",
                      },
                    }}
                  >
                    Sign In
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-[#f0e4d4] bg-[#fffbf5] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <Logo size="sm" />
            <p className="text-xs text-[#6b7280]">
              Outlook to Google Workspace migration for Emails, Contacts &amp; Calendar Events.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-sm font-medium text-[#4b5563]">
            <a href="#what-migrates" className="hover:text-[#ea580c] transition-colors">
              What Migrates
            </a>
            <a href="#how-it-works" className="hover:text-[#ea580c] transition-colors">
              How It Works
            </a>
            <a href="#security" className="hover:text-[#ea580c] transition-colors">
              Security
            </a>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => navigate("/dashboard")}
                className="hover:text-[#ea580c] transition-colors cursor-pointer"
              >
                Open Dashboard
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openAuthCard("login")}
                  className="hover:text-[#ea580c] transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => openAuthCard("signup")}
                  className="hover:text-[#ea580c] transition-colors cursor-pointer"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>
        </div>
      </footer>

      {/* FLOATING AUTH CARD MODAL */}
      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        initialEmail={location.state?.email || ""}
        redirectTo={location.state?.from?.pathname || "/dashboard"}
        onClose={closeAuthCard}
      />
    </div>
  );
}
