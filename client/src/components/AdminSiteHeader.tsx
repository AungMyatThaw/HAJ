import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ActionIcon,
  Anchor,
  Box,
  Button,
  Container,
  Group,
  Modal,
  Stack,
  Text,
  Tooltip,
} from "@mantine/core";
import { IconLayoutDashboard } from "@tabler/icons-react";
import {
  clearAdminClientPreview,
  clearCurrentAdmin,
  getCurrentAdmin,
  startAdminClientPreview,
} from "../utils/auth";
import { getCompanyById } from "../services/companyService";

function scrollToHash(hash: string) {
  const id = hash.replace("#", "");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function AdminSiteHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = getCurrentAdmin();
  const isHome = location.pathname.toLowerCase() === "/home";

  const [companyName, setCompanyName] = useState<string>("");
  const [logoutModalOpened, setLogoutModalOpened] = useState(false);

  useEffect(() => {
    if (!admin?.companyId || admin.companyId <= 0) {
      setCompanyName("");
      return;
    }
    getCompanyById(admin.companyId)
      .then((data) => {
        setCompanyName(data.name || "");
      })
      .catch((err) => {
        console.error("Failed to load company in header:", err);
      });
  }, [admin?.companyId]);

  const handleLogout = () => {
    clearCurrentAdmin();
    clearAdminClientPreview();
    navigate("/login");
  };

  const handleLogo = () => {
    clearAdminClientPreview();
    navigate("/dashboard");
  };

  const goHomeSection = (hash: string) => {
    startAdminClientPreview();
    if (isHome) {
      scrollToHash(hash);
      return;
    }
    navigate(`/Home${hash}`);
  };

  const handleGoHome = () => {
    goHomeSection("#hero");
  };

  const handleGoJobs = () => {
    startAdminClientPreview();
    navigate("/");
  };

  return (
    <>
      <Box
        component="header"
        style={{
          backgroundColor: "#FFFFFF",
          borderBottom: "1px solid #E2E8F0",
          height: 60,
          display: "flex",
          alignItems: "center",
        }}
      >
        <Container size="xl" style={{ width: "100%", position: "relative" }}>
          <Group justify="space-between" align="center" style={{ width: "100%" }}>
            <Text
              fw={800}
              size="lg"
              c="#1E293B"
              style={{ letterSpacing: "-0.5px", cursor: "pointer" }}
              onClick={handleLogo}
            >
              Logo Name
            </Text>

            <Group gap={16} align="center">
              <Stack gap={2} align="flex-end" justify="center" style={{ textAlign: "right" }}>
                {companyName && (
                  <Text size="xs" fw={700} c="#1E293B" style={{ lineHeight: 1.2 }}>
                    {companyName}
                  </Text>
                )}
                <Group gap={6} align="center">
                  <Anchor
                    component="button"
                    size="xs"
                    c="red"
                    fw={500}
                    underline="always"
                    onClick={() => setLogoutModalOpened(true)}
                    style={{ lineHeight: 1.2 }}
                  >
                    Logout
                  </Anchor>
                  <Text size="xs" c="#CBD5E1" style={{ lineHeight: 1.2, userSelect: "none" }}>|</Text>
                  <Text size="xs" c="#64748B" style={{ lineHeight: 1.2 }}>
                    <Text component="span" fw={600} c="#374151">
                      {admin?.username ?? "Admin"}
                    </Text>
                  </Text>
                </Group>
              </Stack>

              <Tooltip label="Admin Dashboard" withArrow position="bottom">
                <ActionIcon
                  variant="outline"
                  color="green"
                  size={36}
                  radius="md"
                  onClick={() => {
                    clearAdminClientPreview();
                    navigate("/dashboard");
                  }}
                  aria-label="Admin Dashboard"
                >
                  <IconLayoutDashboard size={18} />
                </ActionIcon>
              </Tooltip>
            </Group>
          </Group>

        <Group
          gap="xl"
          visibleFrom="sm"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            pointerEvents: "auto",
            zIndex: 1,
          }}
        >
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className="nav-link"
            onClick={handleGoHome}
          >
            Home
          </Anchor>
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className="nav-link"
            onClick={() => goHomeSection("#about")}
          >
            About
          </Anchor>
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className="nav-link"
            onClick={handleGoJobs}
          >
            Jobs
          </Anchor>
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className="nav-link"
            onClick={() => goHomeSection("#contact")}
          >
            Contact
          </Anchor>
        </Group>
      </Container>
    </Box>

    <Modal
      opened={logoutModalOpened}
      onClose={() => setLogoutModalOpened(false)}
      title={<Text fw={700} size="md">Confirm Logout</Text>}
      centered
      radius="md"
      size="sm"
    >
      <Stack gap="md" align="center">
        <Text size="sm" c="#1E293B" ta="center">
          Are you sure you want to log out?
        </Text>
        <Group justify="center" gap="md" w="100%">
          <Button
            variant="filled"
            color="red"
            radius="sm"
            w={100}
            onClick={() => {
              setLogoutModalOpened(false);
              handleLogout();
            }}
          >
            Log Out
          </Button>
          <Button
            variant="outline"
            color="dark"
            radius="sm"
            w={100}
            onClick={() => setLogoutModalOpened(false)}
            style={{ borderColor: "#000000", color: "#000000" }}
          >
            Cancel
          </Button>
        </Group>
      </Stack>
    </Modal>
  </>
);
}
