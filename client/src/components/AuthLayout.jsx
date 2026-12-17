import React from "react";
import { Link as RouterLink } from "react-router-dom";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import ContactsRoundedIcon from "@mui/icons-material/ContactsRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import { Logo } from "./Logo.jsx";

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="relative flex min-h-screen flex-col bg-slate-950 text-slate-100 lg:flex-row">
      {/* Left branding panel (desktop) */}
      <div className="relative hidden overflow-hidden border-r border-slate-800/80 bg-slate-900/50 p-12 lg:flex lg:w-[46%] lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="relative">
          <RouterLink to="/">
            <Logo />
          </RouterLink>

          <div className="mt-16 max-w-md">
            <h2 className="text-3xl font-extrabold leading-tight text-white">
              Outlook to Google Workspace,{" "}
              <span className="bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">
                done right.
              </span>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Migrate your essential communication data cleanly and securely with
              zero downtime and full fidelity.
            </p>

            <div className="mt-10 space-y-4">
              {[
                {
                  icon: MailOutlineRoundedIcon,
                  color: "text-blue-400 bg-blue-500/15",
                  title: "Emails & Folder Structure",
                  desc: "Outlook folders mapped cleanly to Gmail labels with attachments.",
                },
                {
                  icon: ContactsRoundedIcon,
                  color: "text-emerald-400 bg-emerald-500/15",
                  title: "Contacts & Groups",
                  desc: "Complete address book migrated accurately to Google Contacts.",
                },
                {
                  icon: CalendarMonthRoundedIcon,
                  color: "text-cyan-400 bg-cyan-500/15",
                  title: "Calendar Events",
                  desc: "Single and recurring meetings with attendees and reminders.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-xl border border-slate-800/80 bg-slate-950/60 p-4"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.color}`}
                    >
                      <Icon fontSize="small" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <p className="relative text-xs text-slate-500">
          Protected by OTP verification, bcrypt hashing, and rotating JWT tokens.
        </p>
      </div>

      {/* Right form panel */}
      <div className="relative flex flex-1 flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <RouterLink
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 transition-colors hover:text-white"
            >
              <ArrowBackRoundedIcon fontSize="small" />
              Back to home
            </RouterLink>
            <div className="lg:hidden">
              <Logo size="sm" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/70 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
            <h1 className="text-2xl font-extrabold text-white">{title}</h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-slate-400">{subtitle}</p>
            )}

            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
