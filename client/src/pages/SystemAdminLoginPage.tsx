import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Box,
  Container,
  Paper,
  Title,
  Text,
  TextInput,
  PasswordInput,
  Button,
  Alert,
  Stack,
  Badge,
  Group,
} from "@mantine/core";
import {
  IconShieldLock,
  IconLock,
  IconUser,
  IconAlertCircle,
  IconArrowRight,
  IconArrowLeft,
} from "@tabler/icons-react";
import { loginSystemAdmin, setSystemAdmin } from "../services/authService";

export default function SystemAdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await loginSystemAdmin(cleanUser, password);
      if (res.systemAdmin) {
        setSystemAdmin(res.systemAdmin);
        // Navigate to the register page where Step 1 (package setup) is ready for system admin
        navigate("/register");
      }
    } catch (err: any) {
      setError(err.message || "Invalid system admin credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Banner */}
      <Box
        style={{
          backgroundColor: "#0F172A",
          padding: "50px 20px 36px",
          textAlign: "center",
          borderBottom: "1px solid #1E293B",
        }}
      >
        <Group justify="center" mb="xs">
          <Badge color="blue" variant="filled" size="lg" radius="sm">
            CONTROL ACCESS
          </Badge>
        </Group>
        <Title
          ta="center"
          style={{
            fontFamily: "Greycliff CF, sans-serif",
            fontWeight: 900,
            color: "#FFFFFF",
            fontSize: "28px",
          }}
        >
          System Admin Portal
        </Title>
        <Text size="sm" ta="center" mt={6} style={{ color: "#94A3B8" }}>
          Authorize packages and control Chief Admin account invitations
        </Text>
      </Box>

      {/* Main Content Container */}
      <Box
        style={{
          backgroundColor: "var(--color-bg-page, #F8FAFC)",
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "40px 20px 60px",
        }}
      >
        <Container size={440} style={{ width: "100%", maxWidth: "440px" }}>
          <Paper
            withBorder
            shadow="sm"
            radius="md"
            p={32}
            bg="#FFFFFF"
            style={{ border: "1px solid #E2E8F0" }}
          >
            <Box style={{ textAlign: "center" }} mb={24}>
              <IconShieldLock size={46} color="#2563EB" style={{ marginBottom: "8px" }} />
              <Title order={3} size="h4" c="#1E293B">
                System Admin Login
              </Title>
              <Text size="xs" c="dimmed" mt={4}>
                Credentials authenticated against system admin profile
              </Text>
            </Box>

            {error && (
              <Alert
                icon={<IconAlertCircle size={16} />}
                color="red"
                title="Authentication Failed"
                mb={20}
                radius="md"
                withCloseButton
                onClose={() => setError(null)}
              >
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <Stack gap="md">
                <TextInput
                  label="System Admin Username"
                  placeholder="e.g. systemadmin"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                  leftSection={<IconUser size={16} color="#64748B" />}
                />

                <PasswordInput
                  label="Password"
                  placeholder="Enter your system admin password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                  leftSection={<IconLock size={16} color="#64748B" />}
                />

                <Button
                  type="submit"
                  fullWidth
                  mt="sm"
                  loading={loading}
                  color="blue"
                  size="md"
                  rightSection={<IconArrowRight size={16} />}
                >
                  Log In as System Admin
                </Button>

                <Group justify="center" mt="xs">
                  <Link
                    to="/login"
                    style={{
                      color: "#64748B",
                      fontSize: "13px",
                      textDecoration: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <IconArrowLeft size={14} /> Back to Regular Admin Login
                  </Link>
                </Group>
              </Stack>
            </form>
          </Paper>
        </Container>
      </Box>
    </Box>
  );
}
