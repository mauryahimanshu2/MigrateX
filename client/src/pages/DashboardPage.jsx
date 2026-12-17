import React, { useCallback, useEffect, useState } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  LinearProgress,
  Skeleton,
} from "@mui/material";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import MailOutlineRoundedIcon from "@mui/icons-material/MailOutlineRounded";
import ContactsRoundedIcon from "@mui/icons-material/ContactsRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import LinkOffRoundedIcon from "@mui/icons-material/LinkOffRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { Logo } from "../components/Logo.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { oauthService } from "../services/oauthService.js";
import { migrationService } from "../services/migrationService.js";
import { extractApiError } from "../services/api.js";

const WORKLOADS = [
  {
    key: "emails",
    title: "Emails",
    buttonLabel: "Migrate Emails",
    unit: "emails",
    desc: "Folders → Gmail labels, headers, HTML/text body, attachments & read status",
    icon: MailOutlineRoundedIcon,
    accent: "text-[#ea580c]",
  },
  {
    key: "contacts",
    title: "Contacts",
    buttonLabel: "Migrate Contacts",
    unit: "contacts",
    desc: "Names, emails, phone numbers, company, job title, addresses & notes",
    icon: ContactsRoundedIcon,
    accent: "text-[#d97706]",
  },
  {
    key: "events",
    title: "Calendar Events",
    buttonLabel: "Migrate Calendar Events",
    unit: "events",
    desc: "Subjects, descriptions, time zones, locations, attendees & recurrence",
    icon: CalendarMonthRoundedIcon,
    accent: "text-[#c2410c]",
  },
];

const EMPTY_SUMMARY = {
  emails: { completedCount: 0, failedCount: 0, latestJob: null, recentErrors: [] },
  contacts: { completedCount: 0, failedCount: 0, latestJob: null, recentErrors: [] },
  events: { completedCount: 0, failedCount: 0, latestJob: null, recentErrors: [] },
};

const INITIAL_FILTERS = {
  emails: { preset: "all", fromDate: "", toDate: "", folderIds: [] },
  events: { preset: "all", fromDate: "", toDate: "", folderIds: [] },
};

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getPresetRange(preset) {
  const today = new Date();
  const todayStr = toDateInputValue(today);

  if (preset === "30d") {
    const start = new Date(today);
    start.setDate(start.getDate() - 30);
    return { fromDate: toDateInputValue(start), toDate: todayStr };
  }
  if (preset === "6m") {
    const start = new Date(today);
    start.setMonth(start.getMonth() - 6);
    return { fromDate: toDateInputValue(start), toDate: todayStr };
  }
  if (preset === "1y") {
    const start = new Date(today);
    start.setFullYear(start.getFullYear() - 1);
    return { fromDate: toDateInputValue(start), toDate: todayStr };
  }
  if (preset === "upcoming") {
    return { fromDate: todayStr, toDate: "" };
  }
  return { fromDate: "", toDate: "" };
}

function hasActiveFilter(filter) {
  if (!filter) return false;
  return Boolean(
    filter.fromDate ||
      filter.toDate ||
      (Array.isArray(filter.folderIds) && filter.folderIds.length > 0)
  );
}

export function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loggingOut, setLoggingOut] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [connectingMicrosoft, setConnectingMicrosoft] = useState(false);
  const [disconnectingMicrosoft, setDisconnectingMicrosoft] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [disconnectingGoogle, setDisconnectingGoogle] = useState(false);

  const [connections, setConnections] = useState({
    microsoft: null,
    google: null,
  });

  const [counts, setCounts] = useState(null); // { emails, contacts, events } | null
  const [loadingCounts, setLoadingCounts] = useState(false);
  const [countsError, setCountsError] = useState(null);
  const [mailFolders, setMailFolders] = useState([]);
  const [loadingFolders, setLoadingFolders] = useState(false);

  const [workloadFilters, setWorkloadFilters] = useState(INITIAL_FILTERS);
  const [selectedTab, setSelectedTab] = useState("emails");
  const [expandedFilters, setExpandedFilters] = useState({
    emails: true,
    events: true,
  });
  const [filteredCounts, setFilteredCounts] = useState({ emails: null, events: null });
  const [loadingFilteredCounts, setLoadingFilteredCounts] = useState({
    emails: false,
    events: false,
  });

  const [activeJob, setActiveJob] = useState(null);
  const [migrationSummary, setMigrationSummary] = useState(EMPTY_SUMMARY);
  const [startingType, setStartingType] = useState(null);
  const [retryingType, setRetryingType] = useState(null);
  const [stoppingJob, setStoppingJob] = useState(false);
  const [expandedErrors, setExpandedErrors] = useState({});

  const [banner, setBanner] = useState(null); // { severity: "success" | "error", text: string }

  const fetchOAuthStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const data = await oauthService.getStatus();
      setConnections({
        microsoft: data?.connections?.microsoft || null,
        google: data?.connections?.google || null,
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const fetchMicrosoftCounts = useCallback(async () => {
    setLoadingCounts(true);
    setCountsError(null);
    try {
      const data = await oauthService.getMicrosoftCounts();
      setCounts(data?.counts || null);
    } catch (err) {
      const parsed = extractApiError(err);
      setCountsError(parsed.message || "Failed to load Outlook item counts.");
    } finally {
      setLoadingCounts(false);
    }
  }, []);

  const fetchMicrosoftFolders = useCallback(async () => {
    setLoadingFolders(true);
    try {
      const data = await oauthService.getMicrosoftFolders();
      setMailFolders(Array.isArray(data?.folders) ? data.folders : []);
    } catch {
      setMailFolders([]);
    } finally {
      setLoadingFolders(false);
    }
  }, []);

  const fetchMigrationStatus = useCallback(async () => {
    try {
      const data = await migrationService.getStatus();
      setActiveJob(data?.activeJob || null);
      setMigrationSummary(data?.summary || EMPTY_SUMMARY);
    } catch {
      // Non-blocking background poll
    }
  }, []);

  useEffect(() => {
    fetchOAuthStatus();
  }, [fetchOAuthStatus]);

  useEffect(() => {
    if (connections.microsoft?.connected) {
      fetchMicrosoftCounts();
      fetchMicrosoftFolders();
    } else {
      setCounts(null);
      setCountsError(null);
      setMailFolders([]);
      setWorkloadFilters(INITIAL_FILTERS);
      setFilteredCounts({ emails: null, events: null });
    }
  }, [
    connections.microsoft?.connected,
    connections.microsoft?.email,
    fetchMicrosoftCounts,
    fetchMicrosoftFolders,
  ]);

  // Debounced live preview count for Emails & Calendar Events when filters are active
  useEffect(() => {
    if (!connections.microsoft?.connected) return undefined;

    const filter = workloadFilters.emails;
    if (!hasActiveFilter(filter)) {
      setFilteredCounts((prev) => ({ ...prev, emails: null }));
      setLoadingFilteredCounts((prev) => ({ ...prev, emails: false }));
      return undefined;
    }

    if (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) {
      return undefined;
    }

    let cancelled = false;
    setLoadingFilteredCounts((prev) => ({ ...prev, emails: true }));
    const timer = setTimeout(async () => {
      try {
        const data = await oauthService.previewMicrosoftCount("emails", {
          fromDate: filter.fromDate || null,
          toDate: filter.toDate || null,
          folderIds: filter.folderIds,
        });
        if (!cancelled) {
          setFilteredCounts((prev) => ({ ...prev, emails: data?.count ?? null }));
        }
      } catch {
        if (!cancelled) {
          setFilteredCounts((prev) => ({ ...prev, emails: null }));
        }
      } finally {
        if (!cancelled) {
          setLoadingFilteredCounts((prev) => ({ ...prev, emails: false }));
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [connections.microsoft?.connected, workloadFilters.emails]);

  useEffect(() => {
    if (!connections.microsoft?.connected) return undefined;

    const filter = workloadFilters.events;
    if (!hasActiveFilter(filter)) {
      setFilteredCounts((prev) => ({ ...prev, events: null }));
      setLoadingFilteredCounts((prev) => ({ ...prev, events: false }));
      return undefined;
    }

    if (filter.fromDate && filter.toDate && filter.fromDate > filter.toDate) {
      return undefined;
    }

    let cancelled = false;
    setLoadingFilteredCounts((prev) => ({ ...prev, events: true }));
    const timer = setTimeout(async () => {
      try {
        const data = await oauthService.previewMicrosoftCount("events", {
          fromDate: filter.fromDate || null,
          toDate: filter.toDate || null,
          folderIds: [],
        });
        if (!cancelled) {
          setFilteredCounts((prev) => ({ ...prev, events: data?.count ?? null }));
        }
      } catch {
        if (!cancelled) {
          setFilteredCounts((prev) => ({ ...prev, events: null }));
        }
      } finally {
        if (!cancelled) {
          setLoadingFilteredCounts((prev) => ({ ...prev, events: false }));
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [connections.microsoft?.connected, workloadFilters.events]);

  useEffect(() => {
    if (connections.microsoft?.connected && connections.google?.connected) {
      fetchMigrationStatus();
    } else {
      setActiveJob(null);
      setMigrationSummary(EMPTY_SUMMARY);
    }
  }, [
    connections.microsoft?.connected,
    connections.microsoft?.email,
    connections.google?.connected,
    connections.google?.email,
    fetchMigrationStatus,
  ]);

  // Subscribe to real-time SSE migration progress when both accounts are connected
  // (with automatic lightweight fallback polling only if the SSE stream drops)
  useEffect(() => {
    if (!connections.microsoft?.connected || !connections.google?.connected) {
      return undefined;
    }

    let fallbackIntervalId = null;
    const stopFallbackPolling = () => {
      if (fallbackIntervalId) {
        clearInterval(fallbackIntervalId);
        fallbackIntervalId = null;
      }
    };

    const eventSource = migrationService.createProgressStream();

    const handleLiveJobEvent = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload?.job) {
          setActiveJob(payload.job);
        }
      } catch {
        // Ignore malformed SSE event payload
      }
    };

    const handleFinishedEvent = () => {
      setActiveJob(null);
      fetchMigrationStatus();
    };

    eventSource.addEventListener("connected", () => {
      stopFallbackPolling();
    });
    eventSource.addEventListener("started", handleLiveJobEvent);
    eventSource.addEventListener("progress", handleLiveJobEvent);
    eventSource.addEventListener("stopping", handleLiveJobEvent);
    eventSource.addEventListener("finished", handleFinishedEvent);

    eventSource.onerror = () => {
      // Browser EventSource auto-reconnects; poll gently while disconnected
      if (!fallbackIntervalId) {
        fallbackIntervalId = setInterval(() => {
          fetchMigrationStatus();
        }, 5000);
      }
    };

    return () => {
      stopFallbackPolling();
      eventSource.close();
    };
  }, [
    connections.microsoft?.connected,
    connections.google?.connected,
    fetchMigrationStatus,
  ]);

  // Handle OAuth callback query params (?provider=microsoft|google&status=connected|error)
  useEffect(() => {
    const provider = searchParams.get("provider");
    const status = searchParams.get("status");
    const reason = searchParams.get("reason");

    if ((provider === "microsoft" || provider === "google") && status) {
      const providerLabel =
        provider === "microsoft" ? "Microsoft Outlook" : "Google Workspace";

      if (status === "connected") {
        setBanner({
          severity: "success",
          text: `${providerLabel} account connected successfully!`,
        });
        fetchOAuthStatus();
      } else {
        setBanner({
          severity: "error",
          text: reason || `Failed to connect ${providerLabel} account.`,
        });
      }

      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, fetchOAuthStatus]);

  const handleConnectMicrosoft = async () => {
    setBanner(null);
    setConnectingMicrosoft(true);
    try {
      const data = await oauthService.getMicrosoftAuthUrl();
      if (data?.url) {
        window.location.href = data.url;
      } else {
        setBanner({
          severity: "error",
          text: "Could not retrieve Microsoft authorization URL.",
        });
        setConnectingMicrosoft(false);
      }
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
      setConnectingMicrosoft(false);
    }
  };

  const handleDisconnectMicrosoft = async () => {
    setBanner(null);
    setDisconnectingMicrosoft(true);
    try {
      const data = await oauthService.disconnectMicrosoft();
      setConnections((prev) => ({ ...prev, microsoft: null }));
      setCounts(null);
      setCountsError(null);
      setBanner({
        severity: "success",
        text: data?.message || "Microsoft Outlook account disconnected.",
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
    } finally {
      setDisconnectingMicrosoft(false);
    }
  };

  const handleConnectGoogle = async () => {
    setBanner(null);
    setConnectingGoogle(true);
    try {
      const data = await oauthService.getGoogleAuthUrl();
      if (data?.url) {
        window.location.href = data.url;
      } else {
        setBanner({
          severity: "error",
          text: "Could not retrieve Google authorization URL.",
        });
        setConnectingGoogle(false);
      }
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
      setConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setBanner(null);
    setDisconnectingGoogle(true);
    try {
      const data = await oauthService.disconnectGoogle();
      setConnections((prev) => ({ ...prev, google: null }));
      setBanner({
        severity: "success",
        text: data?.message || "Google Workspace account disconnected.",
      });
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
    } finally {
      setDisconnectingGoogle(false);
    }
  };

  const handleStartMigration = async (type) => {
    setBanner(null);
    setStartingType(type);
    try {
      const currentFilter = workloadFilters[type];
      const filtersPayload = hasActiveFilter(currentFilter)
        ? {
            fromDate: currentFilter.fromDate || null,
            toDate: currentFilter.toDate || null,
            folderIds: currentFilter.folderIds || [],
          }
        : null;

      const data = await migrationService.start(type, filtersPayload);
      setActiveJob(data?.job || null);
      await fetchMigrationStatus();
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
    } finally {
      setStartingType(null);
    }
  };

  const applyFilterPreset = (type, preset) => {
    const range = getPresetRange(preset);
    setWorkloadFilters((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        preset,
        fromDate: range.fromDate,
        toDate: range.toDate,
      },
    }));
  };

  const updateFilterDate = (type, field, value) => {
    setWorkloadFilters((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        preset: "custom",
        [field]: value,
      },
    }));
  };

  const toggleEmailFolder = (folderId) => {
    setWorkloadFilters((prev) => {
      const current = prev.emails.folderIds || [];
      const exists = current.includes(folderId);
      const nextFolderIds = exists
        ? current.filter((id) => id !== folderId)
        : [...current, folderId];
      return {
        ...prev,
        emails: {
          ...prev.emails,
          folderIds: nextFolderIds,
        },
      };
    });
  };

  const excludeSpamAndTrashFolders = () => {
    const excluded = new Set(["junk email", "spam", "deleted items", "trash"]);
    const selectedIds = mailFolders
      .filter((f) => !excluded.has(f.fullPath.toLowerCase()))
      .map((f) => f.id);
    setWorkloadFilters((prev) => ({
      ...prev,
      emails: {
        ...prev.emails,
        folderIds: selectedIds,
      },
    }));
  };

  const resetWorkloadFilter = (type) => {
    setWorkloadFilters((prev) => ({
      ...prev,
      [type]: { ...INITIAL_FILTERS[type] },
    }));
  };

  const handleStopMigration = async () => {
    if (!activeJob?.id) return;
    setBanner(null);
    setStoppingJob(true);
    try {
      const data = await migrationService.stop(activeJob.id);
      setActiveJob(data?.job || null);
      await fetchMigrationStatus();
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
    } finally {
      setStoppingJob(false);
    }
  };

  const handleRetryFailed = async (type) => {
    setBanner(null);
    setRetryingType(type);
    try {
      const data = await migrationService.retryFailed(type);
      setActiveJob(data?.job || null);
      await fetchMigrationStatus();
    } catch (err) {
      const parsed = extractApiError(err);
      setBanner({ severity: "error", text: parsed.message });
    } finally {
      setRetryingType(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const msAccount = connections.microsoft;
  const googleAccount = connections.google;
  const bothConnected = Boolean(msAccount?.connected && googleAccount?.connected);
  const hasRunningJob = Boolean(
    activeJob && (activeJob.status === "running" || activeJob.status === "stopping")
  );

  return (
    <div className="min-h-screen bg-[#fffbf5] text-[#111827]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#f0e4d4] bg-[#fffdf9]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <RouterLink to="/">
            <Logo size="sm" />
          </RouterLink>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2.5 sm:flex">
              <div className="text-right">
                <p className="text-base font-bold text-[#111827] leading-tight">
                  {user?.name}
                </p>
                <p className="text-base text-[#6b7280]">{user?.email}</p>
              </div>
            </div>

            <Button
              variant="outlined"
              size="small"
              onClick={handleLogout}
              disabled={loggingOut}
              startIcon={
                loggingOut ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <LogoutRoundedIcon fontSize="small" />
                )
              }
              sx={{
                borderColor: "#e5d5c0",
                color: "#374151",
                "&:hover": {
                  borderColor: "#ef4444",
                  color: "#dc2626",
                  bgcolor: "#fef2f2",
                },
              }}
            >
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-3xl font-bold text-[#111827] sm:text-4xl">
                Welcome, {user?.name?.split(" ")[0] || "there"}
              </h1>
              <Chip
                size="small"
                icon={
                  <VerifiedRoundedIcon
                    sx={{ fontSize: 15, color: "#2563eb !important" }}
                  />
                }
                label="Verified Account"
                sx={{
                  bgcolor: "#eff6ff",
                  color: "#1d4ed8",
                  border: "1px solid #bfdbfe",
                  fontWeight: 600,
                }}
              />
            </div>
            <p className="mt-2 text-base text-[#4b5563]">
              Connect your Microsoft Outlook and Google Workspace accounts, then
              migrate Emails, Contacts, or Calendar Events one at a time.
            </p>
          </div>
        </div>

        {/* Status Feedback Banner */}
        {banner && (
          <Alert
            severity={banner.severity}
            onClose={() => setBanner(null)}
            sx={{ mt: 3, borderRadius: "14px" }}
          >
            {banner.text}
          </Alert>
        )}

        {/* Connection Cards */}
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {/* Source: Microsoft Outlook */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[#efe2d0] bg-white p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#efe2d0] bg-[#fffaf2]">
                    <svg viewBox="0 0 23 23" className="h-5 w-5" aria-hidden="true">
                      <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                      <rect x="12" y="1" width="10" height="10" fill="#7FBA00" />
                      <rect x="1" y="12" width="10" height="10" fill="#00A4EF" />
                      <rect x="12" y="12" width="10" height="10" fill="#FFB900" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#111827]">
                      Source: Microsoft Outlook
                    </h2>
                  </div>
                </div>

                {loadingStatus ? (
                  <CircularProgress size={18} />
                ) : msAccount ? (
                  <Chip
                    icon={
                      <CheckCircleRoundedIcon
                        sx={{ fontSize: 15, color: "#15803d !important" }}
                      />
                    }
                    label="Connected"
                    size="small"
                    sx={{
                      bgcolor: "#f0fdf4",
                      color: "#15803d",
                      border: "1px solid #bbf7d0",
                      fontWeight: 600,
                    }}
                  />
                ) : (
                  <Chip
                    label="Not Connected"
                    size="small"
                    sx={{ bgcolor: "#f5efe6", color: "#6b7280", fontWeight: 600 }}
                  />
                )}
              </div>

              {msAccount && (
                <div className="mt-4 rounded-xl border border-[#f0e4d4] bg-[#fffaf2] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#92400e]">
                    Connected Outlook Mailbox
                  </p>
                  <p className="mt-1 text-base font-bold text-[#111827]">
                    {msAccount.displayName || "Microsoft Account"}
                  </p>
                  <p className="text-base text-[#4b5563]">{msAccount.email}</p>
                </div>
              )}
            </div>

            <div>
              <Divider sx={{ my: 2.5 }} />
              {msAccount ? (
                <div className="flex flex-wrap gap-2.5">
                  <Button
                    variant="outlined"
                    onClick={handleConnectMicrosoft}
                    disabled={
                      connectingMicrosoft || disconnectingMicrosoft || hasRunningJob
                    }
                    startIcon={
                      connectingMicrosoft ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <SwapHorizRoundedIcon />
                      )
                    }
                    sx={{
                      flex: 1,
                      borderColor: "#e5d5c0",
                      color: "#374151",
                      "&:hover": {
                        borderColor: "#ea580c",
                        color: "#ea580c",
                        bgcolor: "#fff5e6",
                      },
                    }}
                  >
                    Switch Account
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={handleDisconnectMicrosoft}
                    disabled={
                      disconnectingMicrosoft || connectingMicrosoft || hasRunningJob
                    }
                    startIcon={
                      disconnectingMicrosoft ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <LinkOffRoundedIcon />
                      )
                    }
                    sx={{
                      borderColor: "#fecaca",
                      color: "#dc2626",
                      "&:hover": {
                        borderColor: "#ef4444",
                        bgcolor: "#fef2f2",
                      },
                    }}
                  >
                    Disconnect
                  </Button>
                </div>
              ) : (
                <Button
                  variant="contained"
                  fullWidth
                  onClick={handleConnectMicrosoft}
                  disabled={connectingMicrosoft || loadingStatus}
                  startIcon={
                    connectingMicrosoft ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <LinkRoundedIcon />
                    )
                  }
                  sx={{
                    py: 1.25,
                    background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                    boxShadow: "0 8px 20px -6px rgba(234, 88, 12, 0.45)",
                    "&:hover": {
                      background:
                        "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                    },
                  }}
                >
                  {connectingMicrosoft
                    ? "Redirecting to Microsoft..."
                    : "Connect Outlook Account"}
                </Button>
              )}
            </div>
          </div>

          {/* Destination: Google Workspace */}
          <div className="flex flex-col justify-between rounded-[22px] border border-[#efe2d0] bg-white p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#efe2d0] bg-[#fffaf2]">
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
                  <div>
                    <h2 className="text-lg font-bold text-[#111827]">
                      Destination: Google Workspace
                    </h2>
                  </div>
                </div>

                {loadingStatus ? (
                  <CircularProgress size={18} />
                ) : googleAccount ? (
                  <Chip
                    icon={
                      <CheckCircleRoundedIcon
                        sx={{ fontSize: 15, color: "#15803d !important" }}
                      />
                    }
                    label="Connected"
                    size="small"
                    sx={{
                      bgcolor: "#f0fdf4",
                      color: "#15803d",
                      border: "1px solid #bbf7d0",
                      fontWeight: 600,
                    }}
                  />
                ) : (
                  <Chip
                    label="Not Connected"
                    size="small"
                    sx={{ bgcolor: "#f5efe6", color: "#6b7280", fontWeight: 600 }}
                  />
                )}
              </div>

              {googleAccount && (
                <div className="mt-4 rounded-xl border border-[#f0e4d4] bg-[#fffaf2] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#92400e]">
                    Connected Google Account
                  </p>
                  <p className="mt-1 text-base font-bold text-[#111827]">
                    {googleAccount.displayName || "Google Account"}
                  </p>
                  <p className="text-base text-[#4b5563]">{googleAccount.email}</p>
                </div>
              )}
            </div>

            <div>
              <Divider sx={{ my: 2.5 }} />
              {googleAccount ? (
                <div className="flex flex-wrap gap-2.5">
                  <Button
                    variant="outlined"
                    onClick={handleConnectGoogle}
                    disabled={
                      connectingGoogle || disconnectingGoogle || hasRunningJob
                    }
                    startIcon={
                      connectingGoogle ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <SwapHorizRoundedIcon />
                      )
                    }
                    sx={{
                      flex: 1,
                      borderColor: "#e5d5c0",
                      color: "#374151",
                      "&:hover": {
                        borderColor: "#ea580c",
                        color: "#ea580c",
                        bgcolor: "#fff5e6",
                      },
                    }}
                  >
                    Switch Account
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={handleDisconnectGoogle}
                    disabled={
                      disconnectingGoogle || connectingGoogle || hasRunningJob
                    }
                    startIcon={
                      disconnectingGoogle ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <LinkOffRoundedIcon />
                      )
                    }
                    sx={{
                      borderColor: "#fecaca",
                      color: "#dc2626",
                      "&:hover": {
                        borderColor: "#ef4444",
                        bgcolor: "#fef2f2",
                      },
                    }}
                  >
                    Disconnect
                  </Button>
                </div>
              ) : (
                <Button
                  variant="contained"
                  fullWidth
                  onClick={handleConnectGoogle}
                  disabled={connectingGoogle || loadingStatus}
                  startIcon={
                    connectingGoogle ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <LinkRoundedIcon />
                    )
                  }
                  sx={{
                    py: 1.25,
                    background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                    boxShadow: "0 8px 20px -6px rgba(234, 88, 12, 0.45)",
                    "&:hover": {
                      background:
                        "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                    },
                  }}
                >
                  {connectingGoogle
                    ? "Redirecting to Google..."
                    : "Connect Google Workspace"}
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Separate Workload Migration Section */}
        <div className="mt-6 rounded-[22px] border border-[#efe2d0] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#111827]">
                Migrate Data (One Workload at a Time)
              </h2>
              <p className="mt-1 text-base text-[#4b5563]">
                Start Emails, Contacts, or Calendar Events separately. Previously
                migrated items are skipped automatically and failed items can be
                retried.
              </p>
            </div>

            {msAccount && (
              <Button
                variant="outlined"
                size="small"
                onClick={() => {
                  fetchMicrosoftCounts();
                  fetchMicrosoftFolders();
                  if (bothConnected) fetchMigrationStatus();
                }}
                disabled={loadingCounts}
                startIcon={
                  loadingCounts ? (
                    <CircularProgress size={14} color="inherit" />
                  ) : (
                    <RefreshRoundedIcon fontSize="small" />
                  )
                }
                sx={{
                  borderColor: "#e5d5c0",
                  color: "#374151",
                  "&:hover": {
                    borderColor: "#ea580c",
                    color: "#ea580c",
                    bgcolor: "#fff5e6",
                  },
                }}
              >
                {loadingCounts ? "Counting..." : "Refresh Counts"}
              </Button>
            )}
          </div>

          {countsError && (
            <Alert
              severity="warning"
              onClose={() => setCountsError(null)}
              sx={{ mt: 2.5, borderRadius: "12px" }}
            >
              {countsError}
            </Alert>
          )}

          {/* Workload Tab Bar */}
          <div
            role="tablist"
            aria-label="Migration workloads"
            className="mt-5 grid grid-cols-1 gap-2.5 rounded-2xl border border-[#efe2d0] bg-[#fffaf2] p-2 sm:grid-cols-3"
          >
            {WORKLOADS.map((tab) => {
              const TabIcon = tab.icon;
              const isSelected = selectedTab === tab.key;
              const tabCount = counts?.[tab.key];
              const tabSummary = migrationSummary[tab.key] || EMPTY_SUMMARY[tab.key];
              const tabIsActiveJob = hasRunningJob && activeJob?.type === tab.key;
              const tabStatus = tabIsActiveJob
                ? activeJob.status
                : tabSummary.latestJob?.status;
              const tabHasFilter = hasActiveFilter(workloadFilters[tab.key]);

              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedTab(tab.key)}
                  className={`flex items-center justify-between gap-2.5 rounded-xl px-4 py-3 text-left transition-all ${
                    isSelected
                      ? "border border-[#f5c78e] bg-white shadow-sm"
                      : "border border-transparent bg-transparent hover:bg-white/70"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isSelected ? "bg-[#fff5e6]" : "bg-[#f8efe2]"
                      }`}
                    >
                      <TabIcon className={tab.accent} sx={{ fontSize: 20 }} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`truncate text-sm font-bold ${
                            isSelected ? "text-[#111827]" : "text-[#4b5563]"
                          }`}
                        >
                          {tab.title}
                        </span>
                        {tabHasFilter && (
                          <span
                            title="Filter active"
                            className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563eb]"
                          />
                        )}
                      </div>
                      <p className="text-sm text-[#6b7280]">
                        {loadingCounts
                          ? "Counting..."
                          : typeof tabCount === "number"
                            ? `${tabCount.toLocaleString()} ${tab.unit}`
                            : "Connect Outlook"}
                      </p>
                    </div>
                  </div>

                  {tabIsActiveJob ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#f5c78e] bg-[#fff5e6] px-2 py-0.5 text-[11px] font-bold text-[#c2410c]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ea580c]" />
                      Live
                    </span>
                  ) : tabStatus === "completed" ? (
                    <span className="shrink-0 rounded-full border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-0.5 text-[11px] font-semibold text-[#15803d]">
                      Done
                    </span>
                  ) : tabStatus === "failed" ? (
                    <span className="shrink-0 rounded-full border border-[#fecaca] bg-[#fef2f2] px-2 py-0.5 text-[11px] font-semibold text-[#dc2626]">
                      Error
                    </span>
                  ) : tabStatus === "stopped" ? (
                    <span className="shrink-0 rounded-full border border-[#fde047] bg-[#fefce8] px-2 py-0.5 text-[11px] font-semibold text-[#a16207]">
                      Stopped
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Focused Active Workload Panel */}
          {(() => {
            const item =
              WORKLOADS.find((w) => w.key === selectedTab) || WORKLOADS[0];
            const Icon = item.icon;
            const outlookTotal = counts?.[item.key];
            const summary = migrationSummary[item.key] || EMPTY_SUMMARY[item.key];
            const isThisActive = hasRunningJob && activeJob?.type === item.key;
            const isAnotherActive = hasRunningJob && activeJob?.type !== item.key;

            const currentJob = isThisActive ? activeJob : summary.latestJob;
            const liveTotal = isThisActive
              ? activeJob.totalCount || outlookTotal || 0
              : typeof outlookTotal === "number"
                ? outlookTotal
                : currentJob?.totalCount || 0;

            const displayMigrated = isThisActive
              ? activeJob.migratedCount
              : summary.completedCount;
            const displaySkipped = isThisActive
              ? activeJob.skippedCount
              : currentJob?.skippedCount || 0;
            const displayFailed = isThisActive
              ? activeJob.failedCount
              : summary.failedCount;

            const displayRemaining = isThisActive
              ? activeJob.remainingCount
              : Math.max(0, liveTotal - summary.completedCount - summary.failedCount);

            const processedForBar = isThisActive
              ? activeJob.migratedCount +
                activeJob.skippedCount +
                activeJob.failedCount
              : summary.completedCount + summary.failedCount;
            const progressPct =
              liveTotal > 0
                ? Math.min(100, Math.round((processedForBar / liveTotal) * 100))
                : 0;

            const showErrors = Boolean(expandedErrors[item.key]);
            const supportsFilter = item.key === "emails" || item.key === "events";
            const itemFilter = supportsFilter ? workloadFilters[item.key] : null;
            const filterActive = hasActiveFilter(itemFilter);
            const showFilterPanel = Boolean(expandedFilters[item.key]);
            const previewCount = supportsFilter ? filteredCounts[item.key] : null;
            const isCountingPreview = supportsFilter
              ? loadingFilteredCounts[item.key]
              : false;
            const dateRangeInvalid = Boolean(
              itemFilter?.fromDate &&
                itemFilter?.toDate &&
                itemFilter.fromDate > itemFilter.toDate
            );

            return (
              <div
                key={item.key}
                role="tabpanel"
                className={`mt-4 rounded-2xl border p-6 transition-all ${
                  isThisActive
                    ? "border-[#ea580c] bg-[#fff8ef] shadow-sm"
                    : "border-[#efe2d0] bg-[#fffdf9]"
                }`}
              >
                <div className="grid items-start gap-6 lg:grid-cols-12">
                  {/* Left Column: Workload Details, Source Count & Filter/Range */}
                  <div className="lg:col-span-7">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#efe2d0] bg-[#fff5e6]">
                          <Icon className={item.accent} />
                        </div>
                        <div>
                          <p className="text-xl font-bold text-[#111827]">
                            {item.title}
                          </p>
                          <p className="text-base text-[#4b5563]">{item.desc}</p>
                        </div>
                      </div>

                      {isThisActive ? (
                        <Chip
                          size="small"
                          label={
                            activeJob.status === "stopping"
                              ? "Stopping..."
                              : activeJob.mode === "retry"
                                ? "Retrying"
                                : "Migrating"
                          }
                          sx={{
                            bgcolor: "#fff5e6",
                            color: "#c2410c",
                            border: "1px solid #f5c78e",
                            fontWeight: 700,
                          }}
                        />
                      ) : currentJob?.status === "completed" ? (
                        <Chip
                          size="small"
                          label="Completed"
                          sx={{
                            bgcolor: "#f0fdf4",
                            color: "#15803d",
                            border: "1px solid #bbf7d0",
                            fontWeight: 600,
                          }}
                        />
                      ) : currentJob?.status === "stopped" ? (
                        <Chip
                          size="small"
                          label="Stopped"
                          sx={{
                            bgcolor: "#fefce8",
                            color: "#a16207",
                            border: "1px solid #fde047",
                            fontWeight: 600,
                          }}
                        />
                      ) : currentJob?.status === "failed" ? (
                        <Chip
                          size="small"
                          label="Error"
                          sx={{
                            bgcolor: "#fef2f2",
                            color: "#dc2626",
                            border: "1px solid #fecaca",
                            fontWeight: 600,
                          }}
                        />
                      ) : null}
                    </div>

                    {/* Source Count & Filter Controls */}
                    {msAccount && (
                      <div className="mt-4 border-t border-[#efe2d0] pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-baseline gap-2">
                            {loadingCounts ? (
                              <Skeleton
                                variant="rounded"
                                width={132}
                                height={36}
                                sx={{ bgcolor: "#f5e6d3" }}
                              />
                            ) : typeof outlookTotal === "number" ? (
                              <>
                                <span className="text-3xl font-bold text-[#ea580c]">
                                  {outlookTotal.toLocaleString()}
                                </span>
                                <span className="text-base font-medium text-[#6b7280]">
                                  total {item.unit} in Outlook
                                </span>
                              </>
                            ) : (
                              <span className="text-base text-[#9ca3af]">
                                Count unavailable
                              </span>
                            )}
                          </div>

                          {supportsFilter && (
                            <div className="flex items-center gap-2.5">
                              {filterActive && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-xs font-semibold text-[#1d4ed8]">
                                  {isCountingPreview ? (
                                    <>
                                      <CircularProgress size={11} />
                                      Counting...
                                    </>
                                  ) : typeof previewCount === "number" ? (
                                    `${previewCount.toLocaleString()} matching ${item.unit}`
                                  ) : null}
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={hasRunningJob}
                                onClick={() =>
                                  setExpandedFilters((prev) => ({
                                    ...prev,
                                    [item.key]: !prev[item.key],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5d5c0] bg-[#fffaf2] px-3 py-1.5 text-xs font-semibold text-[#92400e] transition hover:border-[#ea580c] hover:text-[#ea580c] disabled:opacity-50"
                              >
                                <TuneRoundedIcon sx={{ fontSize: 15 }} />
                                {showFilterPanel ? "Hide Filter" : "Filter & Range"}
                                {filterActive && (
                                  <span className="ml-0.5 inline-block h-2 w-2 rounded-full bg-[#ea580c]" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>

                        {supportsFilter && (
                          <Collapse in={showFilterPanel}>
                            <div className="mt-3.5 space-y-4 rounded-xl border border-[#efe2d0] bg-[#fffaf2] p-4">
                              <div>
                                <div className="mb-2.5 flex items-center justify-between">
                                  <span className="text-sm font-bold uppercase tracking-wider text-[#6b7280]">
                                    Date Range
                                  </span>
                                  {filterActive && (
                                    <button
                                      type="button"
                                      onClick={() => resetWorkloadFilter(item.key)}
                                      className="text-sm font-semibold text-[#ea580c] hover:underline"
                                    >
                                      Reset Filters
                                    </button>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  {(item.key === "events"
                                    ? [
                                        { id: "all", label: "All Time" },
                                        { id: "upcoming", label: "Upcoming Only" },
                                        { id: "30d", label: "Last 30 Days" },
                                        { id: "6m", label: "Last 6 Months" },
                                        { id: "1y", label: "Last 1 Year" },
                                      ]
                                    : [
                                        { id: "all", label: "All Time" },
                                        { id: "30d", label: "Last 30 Days" },
                                        { id: "6m", label: "Last 6 Months" },
                                        { id: "1y", label: "Last 1 Year" },
                                      ]
                                  ).map((preset) => {
                                    const selected = itemFilter.preset === preset.id;
                                    return (
                                      <button
                                        key={preset.id}
                                        type="button"
                                        disabled={hasRunningJob}
                                        onClick={() =>
                                          applyFilterPreset(item.key, preset.id)
                                        }
                                        className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                                          selected
                                            ? "bg-[#ea580c] text-white shadow-xs"
                                            : "border border-[#e5d5c0] bg-white text-[#4b5563] hover:border-[#ea580c]"
                                        }`}
                                      >
                                        {preset.label}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <label className="block">
                                    <span className="block text-sm font-semibold text-[#6b7280]">
                                      From Date
                                    </span>
                                    <input
                                      type="date"
                                      disabled={hasRunningJob}
                                      value={itemFilter.fromDate}
                                      onChange={(e) =>
                                        updateFilterDate(
                                          item.key,
                                          "fromDate",
                                          e.target.value
                                        )
                                      }
                                      className="mt-1 w-full rounded-lg border border-[#e5d5c0] bg-white px-3 py-2 text-base text-[#111827] focus:border-[#ea580c] focus:outline-none"
                                    />
                                  </label>
                                  <label className="block">
                                    <span className="block text-sm font-semibold text-[#6b7280]">
                                      To Date
                                    </span>
                                    <input
                                      type="date"
                                      disabled={hasRunningJob}
                                      value={itemFilter.toDate}
                                      onChange={(e) =>
                                        updateFilterDate(
                                          item.key,
                                          "toDate",
                                          e.target.value
                                        )
                                      }
                                      className="mt-1 w-full rounded-lg border border-[#e5d5c0] bg-white px-3 py-2 text-base text-[#111827] focus:border-[#ea580c] focus:outline-none"
                                    />
                                  </label>
                                </div>

                                {dateRangeInvalid && (
                                  <p className="mt-1.5 text-sm font-medium text-[#dc2626]">
                                    Start date cannot be after end date.
                                  </p>
                                )}
                              </div>

                              {item.key === "emails" && (
                                <div className="border-t border-[#efe2d0] pt-3.5">
                                  <div className="mb-2.5 flex items-center justify-between gap-2">
                                    <span className="text-sm font-bold uppercase tracking-wider text-[#6b7280]">
                                      Outlook Folders (
                                      {itemFilter.folderIds.length === 0
                                        ? "All Folders"
                                        : `${itemFilter.folderIds.length} Selected`}
                                      )
                                    </span>
                                    {mailFolders.length > 0 && (
                                      <div className="flex items-center gap-3">
                                        <button
                                          type="button"
                                          disabled={hasRunningJob}
                                          onClick={excludeSpamAndTrashFolders}
                                          className="text-sm font-semibold text-[#92400e] hover:text-[#ea580c] hover:underline"
                                        >
                                          Exclude Spam &amp; Trash
                                        </button>
                                        {itemFilter.folderIds.length > 0 && (
                                          <button
                                            type="button"
                                            disabled={hasRunningJob}
                                            onClick={() =>
                                              setWorkloadFilters((prev) => ({
                                                ...prev,
                                                emails: {
                                                  ...prev.emails,
                                                  folderIds: [],
                                                },
                                              }))
                                            }
                                            className="text-sm font-semibold text-[#6b7280] hover:underline"
                                          >
                                            Select All
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {loadingFolders ? (
                                    <p className="text-sm text-[#6b7280]">
                                      Loading Outlook folders...
                                    </p>
                                  ) : mailFolders.length === 0 ? (
                                    <p className="text-sm text-[#9ca3af]">
                                      No folders found
                                    </p>
                                  ) : (
                                    <div className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border border-[#efe2d0] bg-white/70 p-2">
                                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                        {mailFolders.map((folder) => {
                                          const checked = itemFilter.folderIds.includes(
                                            folder.id
                                          );
                                          return (
                                            <label
                                              key={folder.id}
                                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-base transition ${
                                                checked
                                                  ? "border-[#f5c78e] bg-[#fff5e6] text-[#92400e]"
                                                  : "border-transparent bg-white text-[#374151] hover:border-[#efe2d0]"
                                              }`}
                                            >
                                              <span className="flex min-w-0 items-center gap-2.5">
                                                <input
                                                  type="checkbox"
                                                  disabled={hasRunningJob}
                                                  checked={checked}
                                                  onChange={() =>
                                                    toggleEmailFolder(folder.id)
                                                  }
                                                  className="h-4 w-4 shrink-0 accent-[#ea580c]"
                                                />
                                                <span
                                                  className="truncate font-medium"
                                                  title={folder.fullPath}
                                                >
                                                  {folder.fullPath}
                                                </span>
                                              </span>
                                              <span className="shrink-0 rounded-md bg-[#f8efe2] px-2 py-0.5 text-xs font-semibold text-[#6b7280]">
                                                {folder.totalItemCount.toLocaleString()}
                                              </span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </Collapse>
                        )}

                        {!supportsFilter && (
                          <div className="mt-4 rounded-xl border border-[#efe2d0] bg-[#fffaf2] p-4 text-base text-[#4b5563]">
                            All Outlook contacts are migrated with duplicate protection.
                            Previously migrated contacts are automatically skipped on
                            subsequent runs.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Column: Progress, Live Stats, Errors & Actions */}
                  <div className="flex flex-col justify-between rounded-2xl border border-[#efe2d0] bg-white p-5 lg:col-span-5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#6b7280]">
                        Migration Progress
                      </p>

                      {(isThisActive || processedForBar > 0) && (
                        <div className="mt-3">
                          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#6b7280]">
                            <span>
                              {isThisActive
                                ? activeJob.mode === "retry"
                                  ? "Retrying failed items"
                                  : "Migrating live..."
                                : "Overall progress"}
                            </span>
                            <span>{progressPct}%</span>
                          </div>
                          <LinearProgress
                            variant={
                              isThisActive && liveTotal === 0
                                ? "indeterminate"
                                : "determinate"
                            }
                            value={progressPct}
                            sx={{
                              height: 9,
                              borderRadius: 999,
                              bgcolor: "#f3e6d4",
                              "& .MuiLinearProgress-bar": {
                                borderRadius: 999,
                                bgcolor: "#ea580c",
                              },
                            }}
                          />
                        </div>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <div className="rounded-xl border border-[#efe2d0] bg-[#fffdf9] px-3.5 py-2.5">
                          <p className="text-sm font-medium text-[#6b7280]">Migrated</p>
                          <p className="mt-0.5 text-xl font-bold text-[#15803d]">
                            {displayMigrated.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#efe2d0] bg-[#fffdf9] px-3.5 py-2.5">
                          <p className="text-sm font-medium text-[#6b7280]">Remaining</p>
                          <p className="mt-0.5 text-xl font-bold text-[#111827]">
                            {displayRemaining.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#efe2d0] bg-[#fffdf9] px-3.5 py-2.5">
                          <p className="text-sm font-medium text-[#6b7280]">Failed</p>
                          <p
                            className={`mt-0.5 text-xl font-bold ${
                              displayFailed > 0
                                ? "text-[#dc2626]"
                                : "text-[#6b7280]"
                            }`}
                          >
                            {displayFailed.toLocaleString()}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#efe2d0] bg-[#fffdf9] px-3.5 py-2.5">
                          <p className="text-sm font-medium text-[#6b7280]">Skipped</p>
                          <p className="mt-0.5 text-xl font-bold text-[#92400e]">
                            {displaySkipped.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      {currentJob?.errorMessage && !isThisActive && (
                        <Alert
                          severity="error"
                          sx={{ mt: 2.5, py: 0.5, borderRadius: "10px", fontSize: "0.875rem" }}
                        >
                          {currentJob.errorMessage}
                        </Alert>
                      )}

                      {summary.recentErrors?.length > 0 && (
                        <div className="mt-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedErrors((prev) => ({
                                ...prev,
                                [item.key]: !prev[item.key],
                              }))
                            }
                            className="flex w-full items-center justify-between gap-1 text-left text-sm font-semibold text-[#dc2626] hover:underline"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <ErrorOutlineRoundedIcon sx={{ fontSize: 17 }} />
                              {showErrors
                                ? "Hide failure reasons"
                                : `See why ${summary.failedCount} item${summary.failedCount === 1 ? "" : "s"} failed`}
                            </span>
                            <span className="text-xs font-bold">
                              {showErrors ? "▲" : "▼"}
                            </span>
                          </button>
                          <Collapse in={showErrors}>
                            <div className="mt-2.5 max-h-44 space-y-2 overflow-y-auto border-t border-[#fecaca] pt-2.5 text-sm text-[#991b1b]">
                              {summary.recentErrors.map((errItem, idx) => (
                                <div
                                  key={errItem.sourceId || idx}
                                  className="rounded-lg border border-[#fecaca]/60 bg-white/80 px-2.5 py-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-[#b91c1c]">
                                      {errItem.errorCode || "MIGRATION_ERROR"}
                                    </span>
                                    {errItem.retryCount > 0 && (
                                      <span className="text-xs font-semibold text-[#991b1b]">
                                        Retried {errItem.retryCount}x
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[#7f1d1d]">
                                    {errItem.errorMessage || "Failed to migrate item"}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </Collapse>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-5 space-y-2.5 border-t border-[#efe2d0] pt-4">
                      {isThisActive ? (
                        <Button
                          variant="contained"
                          color="error"
                          fullWidth
                          onClick={handleStopMigration}
                          disabled={
                            stoppingJob || activeJob.status === "stopping"
                          }
                          startIcon={
                            stoppingJob || activeJob.status === "stopping" ? (
                              <CircularProgress size={16} color="inherit" />
                            ) : (
                              <StopRoundedIcon />
                            )
                          }
                          sx={{ py: 1.25 }}
                        >
                          {activeJob.status === "stopping"
                            ? "Stopping..."
                            : "Stop Migration"}
                        </Button>
                      ) : (
                        <Button
                          variant="contained"
                          fullWidth
                          onClick={() => handleStartMigration(item.key)}
                          disabled={
                            !bothConnected ||
                            isAnotherActive ||
                            startingType !== null ||
                            retryingType !== null ||
                            dateRangeInvalid
                          }
                          startIcon={
                            startingType === item.key ? (
                              <CircularProgress size={16} color="inherit" />
                            ) : (
                              <PlayArrowRoundedIcon />
                            )
                          }
                          sx={{
                            py: 1.25,
                            background:
                              "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                            "&:hover": {
                              background:
                                "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                            },
                            "&.Mui-disabled": {
                              background: "#f3e8d9",
                              color: "#9ca3af",
                            },
                          }}
                        >
                          {startingType === item.key
                            ? "Starting..."
                            : filterActive && typeof previewCount === "number"
                              ? `${item.buttonLabel} (${previewCount.toLocaleString()})`
                              : item.buttonLabel}
                        </Button>
                      )}

                      {bothConnected && summary.failedCount > 0 && !isThisActive && (
                        <Button
                          variant="outlined"
                          fullWidth
                          size="small"
                          onClick={() => handleRetryFailed(item.key)}
                          disabled={
                            isAnotherActive ||
                            startingType !== null ||
                            retryingType !== null
                          }
                          startIcon={
                            retryingType === item.key ? (
                              <CircularProgress size={14} color="inherit" />
                            ) : (
                              <ReplayRoundedIcon fontSize="small" />
                            )
                          }
                          sx={{
                            borderColor: "#fca5a5",
                            color: "#dc2626",
                            "&:hover": {
                              borderColor: "#ef4444",
                              bgcolor: "#fef2f2",
                            },
                          }}
                        >
                          {retryingType === item.key
                            ? "Retrying Failed..."
                            : `Retry Failed (${summary.failedCount})`}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </main>
    </div>
  );
}
