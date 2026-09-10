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
      try {
        const company = await getCompanyById(admin!.companyId);
        navigate(isCompanyProfileComplete(company) ? "/dashboard" : "/admin/company-profile", { replace: true });
      } catch {
        navigate("/admin/company-profile", { replace: true });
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