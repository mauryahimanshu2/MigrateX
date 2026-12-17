import React, { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Button,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Divider,
  Avatar,
} from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import { Logo } from "./Logo.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const NAV_LINKS = [
  { label: "What Migrates", href: "#what-migrates" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Security", href: "#security" },
  { label: "FAQ", href: "#faq" },
];

export function Navbar({ onOpenAuth }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();

  const handleOpenAuth = (mode) => {
    setMobileOpen(false);
    onOpenAuth?.(mode);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#f0e4d4]/90 bg-[#fffdf9]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <RouterLink to="/" className="focus:outline-none">
          <Logo />
        </RouterLink>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-9 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-[15px] font-medium text-[#374151] transition-colors hover:text-[#ea580c]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Desktop actions */}
        <div className="hidden items-center gap-3 md:flex">
          {isAuthenticated ? (
            <Button
              component={RouterLink}
              to="/dashboard"
              variant="contained"
              startIcon={
                user?.name ? (
                  <Avatar
                    sx={{
                      width: 22,
                      height: 22,
                      fontSize: 12,
                      bgcolor: "rgba(255,255,255,0.25)",
                    }}
                  >
                    {user.name[0].toUpperCase()}
                  </Avatar>
                ) : (
                  <DashboardRoundedIcon fontSize="small" />
                )
              }
              sx={{
                background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                boxShadow: "0 8px 22px -6px rgba(234, 88, 12, 0.45)",
                "&:hover": {
                  background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                },
              }}
            >
              Dashboard
            </Button>
          ) : (
            <>
              <Button
                variant="text"
                onClick={() => handleOpenAuth("login")}
                sx={{
                  color: "#374151",
                  fontSize: "0.95rem",
                  "&:hover": { color: "#ea580c", bgcolor: "#fff4e5" },
                }}
              >
                Sign In
              </Button>
              <Button
                variant="contained"
                onClick={() => handleOpenAuth("signup")}
                endIcon={<ArrowForwardRoundedIcon fontSize="small" />}
                sx={{
                  px: 2.75,
                  py: 1.05,
                  fontSize: "0.95rem",
                  background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                  boxShadow: "0 10px 24px -6px rgba(234, 88, 12, 0.45)",
                  "&:hover": {
                    background: "linear-gradient(90deg, #c2410c 0%, #d97706 100%)",
                  },
                }}
              >
                Get Started
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <div className="md:hidden">
          <IconButton
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
            sx={{ color: "#111827" }}
          >
            <MenuRoundedIcon />
          </IconButton>
        </div>
      </div>

      {/* Mobile Drawer */}
      <Drawer
        anchor="right"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        PaperProps={{
          sx: {
            width: 290,
            bgcolor: "#fffdf9",
            borderLeft: "1px solid #f0e4d4",
          },
        }}
      >
        <div className="flex items-center justify-between px-5 py-4">
          <Logo size="sm" />
          <IconButton
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            sx={{ color: "#6b7280" }}
          >
            <CloseRoundedIcon />
          </IconButton>
        </div>
        <Divider />
        <List sx={{ px: 2, py: 2 }}>
          {NAV_LINKS.map((item) => (
            <ListItemButton
              key={item.href}
              component="a"
              href={item.href}
              onClick={() => setMobileOpen(false)}
              sx={{ borderRadius: 2, mb: 0.5 }}
            >
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontWeight: 600, color: "#111827" }}
              />
            </ListItemButton>
          ))}
        </List>
        <Divider />
        <div className="flex flex-col gap-3 p-5">
          {isAuthenticated ? (
            <Button
              component={RouterLink}
              to="/dashboard"
              variant="contained"
              fullWidth
              onClick={() => setMobileOpen(false)}
              startIcon={<DashboardRoundedIcon />}
              sx={{
                background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
              }}
            >
              Open Dashboard
            </Button>
          ) : (
            <>
              <Button
                variant="outlined"
                fullWidth
                onClick={() => handleOpenAuth("login")}
                sx={{ borderColor: "#e5d5c0", color: "#111827" }}
              >
                Sign In
              </Button>
              <Button
                variant="contained"
                fullWidth
                onClick={() => handleOpenAuth("signup")}
                endIcon={<ArrowForwardRoundedIcon />}
                sx={{
                  background: "linear-gradient(90deg, #ea580c 0%, #f59e0b 100%)",
                }}
              >
                Get Started
              </Button>
            </>
          )}
        </div>
      </Drawer>
    </header>
  );
}
