import {
    BrowserRouter,
    Routes,
    Route
} from "react-router-dom";

import Home from "../pages/Home";
import Jobs from "../pages/Jobs";
import JobDetails from "../pages/JobDetails";
import ApplyJob from "../pages/applyJob";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import DashboardPage from "../pages/DashboardPage";
import ApplicantsPage from "../pages/ApplicantsPage";
import AdminJobs from "../pages/AdminJobs";
import AdminJobDetails from "../pages/AdminJobDetails";
import AdminJobCreate from "../pages/AdminJobCreate";
import CompanyProfile from "../pages/companyProfile";
import CompanyCreate from "../pages/CompanyCreate";
function AppRoutes() {

    return (
        <BrowserRouter>

            <Routes>
                <Route
                    path="/Home"
                    element={<div className="main-scaled"><Home /> </div>}
                />

                <Route
                    path="/"
                    element={<div className="main-scaled"><Jobs /></div>}
                />
                <Route
                    path="/jobs/:id"
                    element={<div className="main-scaled"><JobDetails /></div>}
                />
                <Route
                    path="/jobs/:id/apply"
                    element={<div className="main-scaled"><ApplyJob /></div>}
                />
                <Route
                    path="/login"
                    element={<LoginPage />}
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

            </Routes>

        </BrowserRouter>
    );
}

export default AppRoutes;