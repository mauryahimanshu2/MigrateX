import React from "react";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import PeopleOutlineRoundedIcon from "@mui/icons-material/PeopleOutlineRounded";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import NorthEastRoundedIcon from "@mui/icons-material/NorthEastRounded";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";

const WORKLOADS = [
  {
    name: "Emails & Folders",
    detail: "Outlook Mail → Gmail Labels",
    current: "14,280",
    total: "14,280",
    progress: 100,
    complete: true,
    icon: MailOutlineRoundedIcon,
  },
  {
    name: "Contacts & Details",
    detail: "Outlook People → Google Contacts",
    current: "1,840",
    total: "1,840",
    progress: 100,
    complete: true,
    icon: PeopleOutlineRoundedIcon,
  },
  {
    name: "Calendar Events",
    detail: "Outlook Calendar → Google Calendar",
    current: "584",
    total: "620",
    progress: 94,
    complete: false,
    icon: CalendarTodayOutlinedIcon,
  },
];

export function HeroMigrationCard() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] animate-float">
      {/* Warm sunlit glow behind card */}
      <div className="pointer-events-none absolute -inset-5 rounded-[32px] bg-gradient-to-tr from-orange-200/55 via-amber-100/50 to-orange-100/45 blur-2xl" />

      <div className="relative rounded-[26px] border border-[#f0e4d4] bg-[#fffdf9] p-5 shadow-[0_24px_60px_-18px_rgba(180,100,30,0.16)] sm:p-6">
        {/* Header bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#f59e0b] shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#111827]">
              Live Migration Preview
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6b7280]">
            <LockOutlinedIcon sx={{ fontSize: 13, color: "#6b7280" }} />
            <span>HTTPS DIRECT STREAM • ZERO STORAGE</span>
          </div>
        </div>

        {/* Outlook -> Google Workspace Bridge */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#efe2d0] bg-[#fffaf2] px-4 py-3.5">
          {/* Outlook side */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#efe2d0] bg-white shadow-xs">
              <svg viewBox="0 0 23 23" className="h-5 w-5" aria-hidden="true">
                <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                <rect x="12" y="1" width="10" height="10" fill="#7FBA00" />
                <rect x="1" y="12" width="10" height="10" fill="#00A4EF" />
                <rect x="12" y="12" width="10" height="10" fill="#FFB900" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-[#111827]">
                Outlook
              </p>
              <p className="text-[11px] text-[#6b7280]">Microsoft 365</p>
            </div>
          </div>

          {/* Animated warm transfer stream */}
          <div className="relative flex flex-1 min-w-[70px] max-w-[125px] items-center justify-center overflow-hidden">
            <div className="h-[3px] w-full rounded-full bg-gradient-to-r from-orange-200 via-amber-300 to-orange-200" />
            <div className="animate-flow-dot absolute left-0 h-2 w-8 rounded-full bg-gradient-to-r from-[#ea580c] to-[#f59e0b] blur-[1px]" />
            <div className="relative z-10 ml-auto flex h-6 w-6 items-center justify-center rounded-full border border-[#e5d5c0] bg-white text-[#9ca3af] shadow-xs">
              <ArrowForwardRoundedIcon sx={{ fontSize: 13 }} />
            </div>
          </div>

          {/* Google Workspace side */}
          <div className="flex items-center gap-2.5">
            <div className="text-right">
              <div className="flex items-center justify-end gap-1.5">
                <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#b45309]">
                  <SyncRoundedIcon sx={{ fontSize: 10 }} />
                  Syncing
                </span>
                <span className="text-sm font-bold leading-tight text-[#111827]">
                  Google
                </span>
              </div>
              <p className="text-[11px] text-[#6b7280]">Workspace</p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#efe2d0] bg-white shadow-xs">
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* 3 Workload Rows */}
        <div className="space-y-3">
          {WORKLOADS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.name}
                className="rounded-2xl border border-[#efe2d0] bg-white px-4 py-3.5 shadow-[0_2px_10px_-4px_rgba(180,100,30,0.08)]"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#f5dfc2] bg-[#fff5e6] text-[#d97706]">
                      <Icon sx={{ fontSize: 18 }} />
                    </div>
                    <div>
                      <p className="text-sm font-bold leading-tight text-[#111827]">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6b7280]">
                        {item.detail}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-bold text-[#111827]">
                      {item.current}{" "}
                      <span className="font-normal text-[#9ca3af]">
                        / {item.total}
                      </span>
                    </p>
                    {item.complete ? (
                      <p className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#b45309]">
                        <CheckRoundedIcon sx={{ fontSize: 13 }} />
                        Complete
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] font-semibold text-[#6b7280]">
                        {item.progress}%
                      </p>
                    )}
                  </div>
                </div>

                {/* Warm sunset gradient progress bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#f5eadc]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#ea580c] via-[#f27405] to-[#fbbf24] transition-all duration-500"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Stats Summary Box */}
        <div className="mt-4 rounded-2xl border border-[#efe2d0] bg-[#fffaf2] p-4">
          <div className="grid grid-cols-2 divide-x divide-[#ebd8c0]">
            <div className="pr-3">
              <p className="text-[11px] font-medium text-[#6b7280]">
                Migrated Items:
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#15803d]">
                16,704
              </p>
            </div>
            <div className="pl-4">
              <p className="text-[11px] font-medium text-[#6b7280]">
                Remaining / Failed:
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#111827]">
                36 <span className="text-sm font-semibold text-[#6b7280]">/ 0 failed</span>
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#f0e4d4] pt-3 text-[11px] font-medium text-[#6b7280]">
            <span className="inline-flex items-center gap-1">
              <CheckRoundedIcon sx={{ fontSize: 13, color: "#b45309" }} />
              Inbox migrated
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckRoundedIcon sx={{ fontSize: 13, color: "#b45309" }} />
              Contacts synced
            </span>
            <span className="inline-flex items-center gap-1 text-[#92400e]">
              <NorthEastRoundedIcon sx={{ fontSize: 13, color: "#ea580c" }} />
              Calendar sync in progress...
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
