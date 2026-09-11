import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Center, Loader } from "@mantine/core";
import { getCurrentAdmin } from "../utils/auth";
import { getCompanyById, isCompanyProfileComplete } from "../services/companyService";

export default function AdminEntry() {
  const navigate = useNavigate();
  const [admin] = useState(() => getCurrentAdmin());

  useEffect(() => {
    if (!admin) {
      navigate("/login", { replace: true });
      return;
    }

    async function checkCompanyProfile() {
      if (!admin!.companyId || admin!.companyId <= 0) {
        navigate("/admin/company/new", { replace: true });
        return;
      }
      try {
        const company = await getCompanyById(admin!.companyId);
        navigate(isCompanyProfileComplete(company) ? "/dashboard" : "/admin/company/new", { replace: true });
      } catch {
        navigate("/admin/company/new", { replace: true });
      }
    }

    checkCompanyProfile();
  }, [admin, navigate]);

  return (
    <Center style={{ height: "100vh" }}>
      <Loader />
    </Center>
  );
}