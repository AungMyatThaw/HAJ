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
} from "@mantine/core";
import type { AdminUser } from "../services/authService";

export default function DashboardPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);

  useEffect(() => {
    // Check authentication state
    const storedUser = sessionStorage.getItem("adminUser");
    if (!storedUser) {
      navigate("/login");
    } else {
      setAdmin(JSON.parse(storedUser));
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

        {/* Info Card */}
        <Paper withBorder p={30} radius="md">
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
            <Box style={{ marginTop: "15px" }}>
              <Text size="sm" c="dimmed">Unique ID (PK)</Text>
              <Text size="md" fw={600} c="#334155">{admin.id}</Text>
            </Box>
            <Box style={{ marginTop: "15px" }}>
              <Text size="sm" c="dimmed">Company ID (FK)</Text>
              <Text size="md" fw={600} c="#334155">{admin.companyId}</Text>
            </Box>
          </SimpleGrid>
        </Paper>
      </Container>
    </Box>
  );
}
