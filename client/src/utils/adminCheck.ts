import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentAdmin } from "../utils/auth.js";
import type { AdminUser } from "../services/authService.js";

export function isChiefAdminUser(admin: AdminUser | null): boolean {
  if (!admin) return false;
  const role = (admin.role || "").toLowerCase();
  const username = (admin.username || "").toLowerCase();
  const name = (admin.name || "").toLowerCase();
  return (
    role === "chief" ||
    role === "chief_admin" ||
    role.includes("chief") ||
    username.includes("chief") ||
    name.includes("chief")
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