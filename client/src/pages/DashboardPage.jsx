import React, { useEffect, useState } from "react";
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

export default function DashboardPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState(null);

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
          <Group position="apart" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Box>
              <Title order={2} style={{ color: "#1E293B", fontWeight: 800 }}>
                Job Portal Admin Console
              </Title>
              <Text size="xs" color="dimmed">
                Control panel & overview
              </Text>
            </Box>
            <Group>
              <Text size="sm" fw={600} color="#475569">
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

          <SimpleGrid cols={2} spacing="md" breakpoints={[{ maxWidth: "sm", cols: 1 }]}>
            <Box>
              <Text size="sm" color="dimmed">Admin Username</Text>
              <Text size="md" fw={600} color="#334155">{admin.username}</Text>
            </Box>
            <Box>
              <Text size="sm" color="dimmed">Admin Email</Text>
              <Text size="md" fw={600} color="#334155">{admin.email}</Text>
            </Box>
            <Box style={{ marginTop: "15px" }}>
              <Text size="sm" color="dimmed">Unique ID (PK)</Text>
              <Text size="md" fw={600} color="#334155">{admin.id}</Text>
            </Box>
            <Box style={{ marginTop: "15px" }}>
              <Text size="sm" color="dimmed">Company ID (FK)</Text>
              <Text size="md" fw={600} color="#334155">{admin.companyId}</Text>
            </Box>
          </SimpleGrid>
        </Paper>
      </Container>
    </Box>
  );
}
