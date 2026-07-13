import {
    BrowserRouter,
    Routes,
    Route
} from "react-router-dom";

import Jobs from "../pages/Jobs";
import JobDetails from "../pages/JobDetails";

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

            </Routes>

        </BrowserRouter>
    );
}


export default AppRoutes;