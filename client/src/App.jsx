import React, { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute.jsx";

const LandingPage = lazy(() =>
  import("./pages/LandingPage.jsx").then((m) => ({ default: m.LandingPage }))
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage.jsx").then((m) => ({ default: m.DashboardPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fffbf5]">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#f5c78e] border-t-[#ea580c]" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LandingPage initialAuthMode="login" />} />
        <Route path="/signup" element={<LandingPage initialAuthMode="signup" />} />
        <Route
          path="/verify-email"
          element={<LandingPage initialAuthMode="verify-email" />}
        />
        <Route
          path="/forgot-password"
          element={<LandingPage initialAuthMode="forgot-password" />}
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
