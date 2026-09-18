import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  AppShell,
  Anchor,
  Container,
  Group,
  Box,
  Text,
  Button,
  ActionIcon,
  Tooltip,
} from "@mantine/core";
import { IconLayoutDashboard, IconLogout } from "@tabler/icons-react";
import {
  getCurrentAdmin,
  clearCurrentAdmin,
  clearAdminClientPreview,
} from "../utils/auth";
import { getCompanyById } from "../services/companyService";

interface ClientSiteHeaderProps {
  showBrowseJobs?: boolean;
}

function scrollToHash(hash: string) {
  const id = hash.replace("#", "");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function ClientSiteHeader({ showBrowseJobs = true }: ClientSiteHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = getCurrentAdmin();
  const isHome = location.pathname.toLowerCase() === "/home";

  const [companyName, setCompanyName] = useState<string>("");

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
        console.error("Failed to load company in client header:", err);
      });
  }, [admin?.companyId]);

  const handleLogout = () => {
    clearCurrentAdmin();
    navigate("/login");
  };

  const goHomeSection = (hash: string) => {
    if (isHome) {
      scrollToHash(hash);
      return;
    }
    navigate(`/Home${hash}`);
  };

  const handleLogo = () => {
    if (admin) {
      clearAdminClientPreview();
      navigate("/dashboard");
      return;
    }
    if (isHome) {
      scrollToHash("#hero");
      return;
    }
    navigate("/Home");
  };

  const handleGoJobs = () => {
    navigate("/");
  };

  return (
    <AppShell.Header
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

          {admin ? (
            /* Admin Client View: Admin Dashboard button, Company name, Logged in, and Logout */
            <Group gap={16} align="center">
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

              <Box style={{ textAlign: "right" }}>
                {companyName && (
                  <Text size="sm" fw={700} c="#1E293B" style={{ lineHeight: 1.25 }}>
                    {companyName}
                  </Text>
                )}
                <Text size="xs" c="#64748B" style={{ lineHeight: 1.25 }}>
                  Logged in:{" "}
                  <Text component="span" fw={600} c="#374151">
                    {admin?.username ?? "Admin"}
                  </Text>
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
          ) : (
            /* Public Guest View */
            <Group gap="md">
              {showBrowseJobs && (
                <Button size="sm" className="btn-primary" onClick={() => navigate("/")}>
                  Browse Jobs
                </Button>
              )}
            </Group>
          )}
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
            onClick={() => goHomeSection("#hero")}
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
    </AppShell.Header>
  );
}
