import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { AppShell } from "./components/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { PatientSearchPage } from "./pages/PatientSearchPage";
import { ClinicalCriteriaPage } from "./pages/ClinicalCriteriaPage";
import { NcdCriteriaCertificationPage } from "./pages/NcdCriteriaCertificationPage";
import { AdminAccountApprovalPage } from "./pages/AdminAccountApprovalPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ProviderCallbackPage } from "./pages/ProviderCallbackPage";
import { AccessDeniedPage } from "./pages/AccessDeniedPage";
import { NotFoundPage } from "./pages/NotFoundPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/auth/providerid/callback" element={<ProviderCallbackPage />} />
      <Route path="/access-denied" element={<AccessDeniedPage />} />

      <Route path="/patients" element={<Navigate to="/" replace />} />
      <Route
        path="/patients/:hn"
        element={
          <ProtectedRoute>
            <AppShell>
              <PatientSearchPage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/clinical-criteria"
        element={
          <ProtectedRoute>
            <AppShell>
              <ClinicalCriteriaPage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/ncd-criteria-certification"
        element={
          <ProtectedRoute>
            <AppShell>
              <NcdCriteriaCertificationPage />
            </AppShell>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/accounts"
        element={
          <ProtectedRoute>
            <AppShell>
              <AdminAccountApprovalPage />
            </AppShell>
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin/settings"
        element={
          <ProtectedRoute>
            <AppShell>
              <SettingsPage />
            </AppShell>
          </ProtectedRoute>
        }
      />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppShell>
              <PatientSearchPage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <AppShell>
              <DashboardPage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
