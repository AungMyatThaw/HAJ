import {
    BrowserRouter,
    Routes,
    Route
} from "react-router-dom";

import Jobs from "../pages/Jobs";
import JobDetails from "../pages/JobDetails";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import DashboardPage from "../pages/DashboardPage";

function AppRoutes(){

    return (
        <BrowserRouter>

            <Routes>

                <Route 
                    path="/"
                    element={<Jobs />}
                />
                <Route 
                    path="/jobs/:id"
                    element={<JobDetails />}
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