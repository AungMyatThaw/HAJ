import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentAdmin } from "../utils/auth.js";
import type { AdminUser } from "../services/authService.js";

export function isChiefAdminUser(admin: AdminUser | null): boolean {
  if (!admin) return false;
  return (
    admin.role === "chief" ||
    admin.role === "chief_admin" ||
    admin.username?.toLowerCase() === "chiefadmin" ||
    admin.companyId === 0
  );
}

export function useRequireAdmin(): AdminUser | null {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(() => getCurrentAdmin());

  useEffect(() => {
    const current = getCurrentAdmin();
    if (!current) {
      navigate("/login");
    } else {
      setAdmin(current);
    }
  }, [navigate]);

  return admin;
}

export function useRequireChiefAdmin(): AdminUser | null {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(() => getCurrentAdmin());

  useEffect(() => {
    const current = getCurrentAdmin();
    if (!current) {
      navigate("/login");
    } else if (!isChiefAdminUser(current)) {
      navigate("/dashboard");
    } else {
      setAdmin(current);
    }
  }, [navigate]);

  return admin;
}