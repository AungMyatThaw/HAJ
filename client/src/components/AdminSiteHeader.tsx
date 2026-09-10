import { useLocation, useNavigate } from "react-router-dom";
import { ActionIcon, Anchor, Box, Container, Group, Text, Tooltip } from "@mantine/core";
import { IconLogout } from "@tabler/icons-react";
import {
  clearAdminClientPreview,
  clearCurrentAdmin,
  getCurrentAdmin,
  startAdminClientPreview,
} from "../utils/auth";

function scrollToHash(hash: string) {
  const id = hash.replace("#", "");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function AdminSiteHeader() {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = getCurrentAdmin();
  const isHome = location.pathname.toLowerCase() === "/home";

  const handleLogout = () => {
    clearCurrentAdmin();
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
    startAdminClientPreview();
    if (isHome) {
      scrollToHash("#hero");
      return;
    }
    navigate("/Home");
  };

  const handleGoJobs = () => {
    startAdminClientPreview();
    navigate("/");
  };

  return (
    <Box
      style={{
        backgroundColor: "#FFFFFF",
        borderBottom: "1px solid #E2E8F0",
        height: 60,
        display: "flex",
        alignItems: "center",
      }}
    >
      <Container size="xl" style={{ width: "100%" }}>
        <Group justify="space-between" align="center">
          <Text
            fw={800}
            size="lg"
            c="#1E293B"
            style={{ letterSpacing: "-0.5px", cursor: "pointer" }}
            onClick={handleLogo}
          >
            Logo Name
          </Text>

          <Group gap="xl" visibleFrom="sm">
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

          <Group gap={12}>
            <Box
              style={{
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                padding: "6px 14px",
              }}
            >
              <Text size="sm" c="#374151">
                Logged in: <Text component="span" fw={600}>{admin?.username ?? "Admin"}</Text>
              </Text>
            </Box>
            <Tooltip label="Log Out" withArrow position="bottom">
              <ActionIcon
                variant="outline"
                color="red"
                size={36}
                radius="md"
                onClick={handleLogout}
                aria-label="Log Out"
              >
                <IconLogout size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
      </Container>
    </Box>
  );
}
