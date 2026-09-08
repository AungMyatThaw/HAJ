import { Link, useLocation } from "react-router-dom";
import { Group, Text, Divider } from "@mantine/core";

const TABS: { label: string; path: string | null }[] = [
  { label: "Job Post Lists", path: "/dashboard" },
  { label: "Manage Admins", path: null },
  { label: "Company Profile", path: "/admin/company-profile" },
];

export default function AdminTabs() {
  const location = useLocation();

  return (
    <>
      <Group gap="lg" mb="md">
        {TABS.map((tab) => {
          if (tab.path === null) {
            return (
              <Text key={tab.label} size="sm" c="dimmed" style={{ cursor: "not-allowed", opacity: 0.5 }}>
                {tab.label}
              </Text>
            );
          }

          const isActive = location.pathname === tab.path;
          return (
            <Link key={tab.label} to={tab.path} style={{ textDecoration: "none", color: "inherit" }}>
              <Text
                size="sm"
                fw={isActive ? 700 : 400}
                c={isActive ? undefined : "dimmed"}
                style={isActive ? { borderBottom: "2px solid black" } : undefined}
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