import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentAdmin } from "../utils/auth.js"
import type { AdminUser } from "../services/authService.js"



export function useRequireAdmin(): AdminUser | null {
    const navigate = useNavigate();
    const currentAdmin = getCurrentAdmin();

    useEffect (() => {
        if(!currentAdmin){
            navigate("/login");
        }
    }, [currentAdmin, navigate]);
    return currentAdmin;
}

export function useRequireChiefAdmin(): AdminUser | null {
    const navigate = useNavigate();
    const currentAdmin = getCurrentAdmin();

    useEffect(() => {
        if(!currentAdmin) {
            navigate ("/login");
        }
        else if (currentAdmin.role !== "chief_admin") {
            navigate("/dashboard");
        }

        },
        [currentAdmin, navigate]);
        return currentAdmin;

}