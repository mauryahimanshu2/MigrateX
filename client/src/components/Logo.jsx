import React from "react";
import SyncAltRoundedIcon from "@mui/icons-material/SyncAltRounded";

export function Logo({ size = "md" }) {
  const iconBox =
    size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  const textClass = size === "sm" ? "text-lg" : "text-[22px]";

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconBox} flex items-center justify-center bg-gradient-to-br from-[#ea580c] via-[#f27405] to-[#f59e0b] text-white shadow-md shadow-orange-500/25`}
      >
        <SyncAltRoundedIcon fontSize={size === "sm" ? "small" : "medium"} />
      </div>
      <span className={`${textClass} font-bold tracking-tight text-[#111827]`}>
        Migrate
        <span className="bg-gradient-to-r from-[#ea580c] to-[#f59e0b] bg-clip-text text-transparent">
          X
        </span>
      </span>
    </div>
  );
}
