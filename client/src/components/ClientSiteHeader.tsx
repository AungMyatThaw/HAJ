import { useNavigate, useLocation } from "react-router-dom";
import { AppShell, Anchor, Container, Group, Box, Text, Button } from "@mantine/core";
import { getCurrentAdmin, isAdminClientPreview, clearAdminClientPreview } from "../utils/auth";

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
  const showAdminDashboard = Boolean(admin) && isAdminClientPreview();
  const isHome = location.pathname.toLowerCase() === "/home";

  const goHomeSection = (hash: string) => {
    if (isHome) {
      scrollToHash(hash);
      return;
    }
    navigate(`/Home${hash}`);
  };

  const handleLogo = () => {
    if (isHome) {
      scrollToHash("#hero");
      return;
    }
    navigate("/Home");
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
              onClick={() => goHomeSection("#jobs")}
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

          <Group gap="md">
            {showAdminDashboard && (
              <Button
                size="sm"
                variant="outline"
                color="green"
                radius="md"
                onClick={() => {
                  clearAdminClientPreview();
                  navigate("/dashboard");
                }}
              >
                Admin Dashboard
              </Button>
            )}
            {showBrowseJobs && (
              <Button size="sm" className="btn-primary" onClick={() => navigate("/")}>
                Browse Jobs
              </Button>
            )}
          </Group>
        </Group>
      </Container>
    </AppShell.Header>
  );
}
