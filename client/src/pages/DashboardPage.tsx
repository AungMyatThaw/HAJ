import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Container,
  Paper,
  Title,
  Text,
  Button,
  Group,
  Box,
  SimpleGrid,
  Divider,
  Image,
  Avatar,
} from "@mantine/core";
import { getCompanies, type AdminUser, type Company } from "../services/authService";

export default function DashboardPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [_loadingCompany, setLoadingCompany] = useState(false);

  useEffect(() => {
    // Check authentication state
    const storedUser = sessionStorage.getItem("adminUser");
    if (!storedUser) {
      navigate("/login");
    } else {
      const parsedAdmin: AdminUser = JSON.parse(storedUser);
      setAdmin(parsedAdmin);
      if (parsedAdmin.companyId) {
        setLoadingCompany(true);
        getCompanies()
          .then((companies) => {
            const found = companies.find((c) => c.id === parsedAdmin.companyId);
            setCompany(found || null);
          })
          .catch((err) => console.error("Error loading company info:", err))
          .finally(() => setLoadingCompany(false));
      }
    }
  }, [navigate]);

  const handleLogout = () => {
    sessionStorage.removeItem("adminUser");
    navigate("/login");
  };

  if (!admin) {
    return (
      <Box
        style={{
          backgroundColor: "#F8FAFC",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text size="xl">Loading admin session...</Text>
      </Box>
    );
  }

  const logoUrl = company?.logo
    ? company.logo.startsWith("http")
      ? company.logo
      : `http://localhost:5000${company.logo}`
    : null;

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      {/* Top Header Panel */}
      <Box style={{ backgroundColor: "#FFFFFF", borderBottom: "1px solid #E2E8F0", padding: "15px 30px" }}>
        <Container size="xl">
          <Group justify="space-between" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Box>
              <Title order={2} style={{ color: "#1E293B", fontWeight: 800 }}>
                Job Portal Admin Console
              </Title>
              <Text size="xs" c="dimmed">
                Control panel & overview
              </Text>
            </Box>
            <Group>
              <Text size="sm" fw={600} c="#475569">
                Logged in: <span style={{ color: "#16A34A" }}>@{admin.username}</span>
              </Text>
              <Button
                variant="outline"
                color="red"
                size="xs"
                onClick={handleLogout}
              >
                Log Out
              </Button>
            </Group>
          </Group>
        </Container>
      </Box>

      {/* Main Content Area */}
      <Container size="xl" py={40}>
        <Title order={3} mb={20} style={{ color: "#334155" }}>
          Welcome back, {admin.username}!
        </Title>

        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
          {/* Admin Info Card */}
          <Paper withBorder p={30} radius="md" style={{ backgroundColor: "#FFFFFF" }}>
            <Title order={4} mb={15} style={{ color: "#1E293B" }}>
              Admin Credentials Details
            </Title>
            <Divider mb={20} />

            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <Box>
                <Text size="sm" c="dimmed">Admin Username</Text>
                <Text size="md" fw={600} c="#334155">{admin.username}</Text>
              </Box>
              <Box>
                <Text size="sm" c="dimmed">Admin Email</Text>
                <Text size="md" fw={600} c="#334155">{admin.email}</Text>
              </Box>
            </SimpleGrid>
          </Paper>

          {/* Company Profile Card */}
          <Paper withBorder p={30} radius="md" style={{ backgroundColor: "#FFFFFF" }}>
            <Title order={4} mb={15} style={{ color: "#1E293B" }}>
              Company Information
            </Title>
            <Divider mb={20} />

            <Group align="flex-start" gap="lg">
              <Box>
                {logoUrl ? (
                  <Image
                    src={logoUrl}
                    alt={company?.name || "Company Logo"}
                    w={80}
                    h={80}
                    fit="cover"
                    radius="md"
                    style={{ border: "1px solid #CBD5E1" }}
                  />
                ) : (
                  <Avatar color="green" radius="md" size={80}>
                    {company?.name?.[0]?.toUpperCase() || "C"}
                  </Avatar>
                )}
              </Box>

              <Box style={{ flex: 1 }}>
                <Box mb="md">
                  <Text size="sm" c="dimmed">Company Name</Text>
                  <Text size="lg" fw={700} c="#16A34A">
                    {company?.name || "N/A"}
                  </Text>
                </Box>

                <Box>
                  <Text size="sm" c="dimmed">Company Phone Number</Text>
                  <Text size="md" fw={600} c="#334155">
                    {company?.phoneNumber || "N/A"}
                  </Text>
                </Box>
              </Box>
            </Group>
          </Paper>
        </SimpleGrid>
      </Container>
    </Box>
  );
}
