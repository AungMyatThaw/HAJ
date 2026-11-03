import { useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  useNavigate,
} from "react-router-dom";

import Home from "../pages/Home";
import Jobs from "../pages/Jobs";
import JobDetails from "../pages/JobDetails";
import ApplyJob from "../pages/applyJob";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import SystemAdminLoginPage from "../pages/SystemAdminLoginPage";
import DashboardPage from "../pages/DashboardPage";
import ApplicantsPage from "../pages/ApplicantsPage";
import AdminJobs from "../pages/AdminJobs";
import AdminJobDetails from "../pages/AdminJobDetails";
import AdminJobCreate from "../pages/AdminJobCreate";
import CompanyProfile from "../pages/companyProfile";
import CompanyCreate from "../pages/CompanyCreate";
import ManageAdminsPage from "../pages/ManageAdminsPage";
import AdvertisePage from "../pages/AdvertisePage";
import SuperDashboard from "../pages/SuperDashboard";
import CompanyDisplay from "../pages/companyDisplay";
import CompanyList from "../pages/CompanyList";
import PublicCompanyProfile from "../pages/PublicCompanyProfile";

function GlobalKeyboardShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Shortcut: Alt + Shift + A to open Super/System Admin login
      if (
        e.altKey &&
        e.shiftKey &&
        (e.code === "KeyA" || (e.key && e.key.toLowerCase() === "a"))
      ) {
        e.preventDefault();
        navigate("/system-admin/login");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate]);

  return null;
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <GlobalKeyboardShortcuts />
      <Routes>
        <Route
          path="/advertise"
          element={<AdvertisePage />}
        />
        <Route
          path="/advertise-with-us"
          element={<AdvertisePage />}
        />
        <Route
          path="/"
          element={<Home />}
        />
        <Route
          path="/home"
          element={<Home />}
        />
        <Route
          path="/Home"
          element={<Home />}
        />
        <Route
          path="/jobs"
          element={<Jobs />}
        />
        <Route
          path="/jobs/preview"
          element={<JobDetails isPreview />}
        />
        <Route
          path="/jobs/:id"
          element={<JobDetails />}
        />
        <Route
          path="/jobs/:id/apply"
          element={<ApplyJob />}
        />
        <Route
          path="/login"
          element={<LoginPage />}
        />
        <Route
          path="/system-admin/login"
          element={<SystemAdminLoginPage />}
        />
        <Route
          path="/systemadmin/login"
          element={<SystemAdminLoginPage />}
        />
        <Route
          path="/super-admin/login"
          element={<SystemAdminLoginPage />}
        />
        <Route
          path="/superadmin/login"
          element={<SystemAdminLoginPage />}
        />
        <Route
          path="/super/login"
          element={<SystemAdminLoginPage />}
        />
        <Route
          path="/register"
          element={<RegisterPage />}
        />
        <Route
          path="/dashboard"
          element={<DashboardPage />}
        />
        <Route
          path="/admin/manage-admins"
          element={<ManageAdminsPage />}
        />
        <Route
          path="/admin/jobs/:jobId/applicants"
          element={<ApplicantsPage />}
        />
        <Route
          path="/admin/jobs"
          element={<AdminJobs />}
        />
        <Route
          path="/admin/jobs/:id/edit"
          element={<AdminJobDetails />}
        />
        <Route
          path="/admin/jobs/new"
          element={<AdminJobCreate />}
        />
        <Route
          path="/admin/company-profile"
          element={<CompanyProfile />}
        />
        <Route
          path="/admin/company/new"
          element={<CompanyCreate />}
        />
        <Route
          path="/admin/company-create"
          element={<CompanyCreate />}
        />
        <Route 
          path="/super/dashboard"
          element={<SuperDashboard/>} 
        />
        <Route 
          path="/super-admin/dashboard"
          element={<SuperDashboard/>} 
        />
        <Route 
          path="/superadmin/dashboard"
          element={<SuperDashboard/>} 
        />
        <Route
          path="/admin/company-display"
          element={<CompanyDisplay/>}
        />
        <Route
          path="/companies" 
          element={<CompanyList/>}
        />
        <Route
          path="/companies/:id"
          element={<PublicCompanyProfile/>}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default AppRoutes;