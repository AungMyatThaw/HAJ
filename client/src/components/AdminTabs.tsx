import { Link, useLocation } from "react-router-dom";
import { Group, Text, Divider } from "@mantine/core";
import { getCurrentAdmin } from "../utils/auth";
import { isChiefAdminUser } from "../utils/adminCheck";

const TABS: { label: string; path: string; matchPaths: string[] }[] = [
  { label: "Job Post Lists", path: "/dashboard", matchPaths: ["/dashboard", "/admin/jobs", "/admin/job-posts"] },
  { label: "Manage Admins", path: "/admin/manage-admins", matchPaths: ["/admin/manage-admins"] },
  { label: "Company Profile", path: "/admin/company-profile", matchPaths: ["/admin/company-profile"] },
  { label: "Company Display", path: "/admin/company-display", matchPaths: ["/admin/company-display"] },
];

export default function AdminTabs() {
  const location = useLocation();
  const admin = getCurrentAdmin();

  // Links are for Chief Admin only
  if (!isChiefAdminUser(admin)) {
    return null;
  }

  return (
    <>
      <Group gap="xl" mb="md">
        {TABS.map((tab) => {
          const isActive = tab.matchPaths.some(
            (p) => location.pathname === p || (p !== "/dashboard" && location.pathname.startsWith(p))
          );
          return (
            <Link key={tab.label} to={tab.path} style={{ textDecoration: "none" }}>
              <Text
                size="md"
                fw={isActive ? 700 : 500}
                style={{
                  color: isActive ? "#16A34A" : "#64748B",
                  borderBottom: isActive ? "3px solid #16A34A" : "3px solid transparent",
                  paddingBottom: 8,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
                onMouseEnter={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.color = "#16A34A";
                }}
                onMouseLeave={(e) => {
                  if (!isActive) (e.currentTarget as HTMLElement).style.color = "#64748B";
                }}
              >
                {tab.label}
              </Text>
            </Link>
          );
        })}
      </Group>
      <Divider mb="lg" />
    </>
  );
}