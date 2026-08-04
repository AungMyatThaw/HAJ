import {
    BrowserRouter,
    Routes,
    Route
} from "react-router-dom";

import Jobs from "../pages/Jobs";
import JobDetails from "../pages/JobDetails";
import ApplyJob from "../pages/applyJob";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import DashboardPage from "../pages/DashboardPage";

function AppRoutes(){

    return (
        <BrowserRouter>

            <Routes>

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

            </Routes>

        </BrowserRouter>
    );
}


export default AppRoutes;