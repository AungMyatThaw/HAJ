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
  Modal,
  Stack,
  Menu,
} from "@mantine/core";
import { IconLayoutDashboard, IconChevronDown, IconArrowLeft } from "@tabler/icons-react";
import {
  getCurrentAdmin,
  clearCurrentAdmin,
  clearAdminClientPreview,
} from "../utils/auth";
import { getCompanyById } from "../services/companyService";
import { getJobGroups } from "../services/authService";

interface ClientSiteHeaderProps {
  showBrowseJobs?: boolean;
  showJobGroups?: boolean;
  showBackButton?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}

function scrollToHash(hash: string) {
  const id = hash.replace("#", "");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function ClientSiteHeader({
  showBrowseJobs = true,
  showJobGroups,
  showBackButton,
  onBack,
  rightAction,
}: ClientSiteHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = getCurrentAdmin();
  const isHome = location.pathname.toLowerCase() === "/home";
  const isJobs = location.pathname === "/" || location.pathname.toLowerCase().startsWith("/jobs");
  const isJobPage = location.pathname === "/" || location.pathname.toLowerCase() === "/jobs";
  const isJobDetailsPage =
    location.pathname.toLowerCase().startsWith("/jobs/") &&
    location.pathname.toLowerCase() !== "/jobs";

  const shouldShowBack =
    showBackButton !== undefined ? showBackButton : isJobPage;
  const shouldShowJobGroups =
    showJobGroups !== undefined ? showJobGroups : isHome;

  const [jobGroups, setJobGroups] = useState<string[]>([]);
  const [isBackHovered, setIsBackHovered] = useState(false);

  useEffect(() => {
    getJobGroups()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setJobGroups([...data].sort((a, b) => a.localeCompare(b)));
        }
      })
      .catch((err) => {
        console.error("Failed to load job groups in header:", err);
      });
  }, []);

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (isJobDetailsPage) {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate("/jobs");
      }
      return;
    }
    if (isJobPage) {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate("/home");
      }
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/home");
    }
  };

  const [activeSection, setActiveSection] = useState<string>(() => {
    if (location.pathname.toLowerCase() === "/home") {
      if (location.hash === "#about") return "about";
      if (location.hash === "#contact") return "contact";
      return "hero";
    }
    return "";
  });

  const [companyName, setCompanyName] = useState<string>("");
  const [logoutModalOpened, setLogoutModalOpened] = useState(false);

  useEffect(() => {
    if (!isHome) {
      setActiveSection("");
      return;
    }

    const updateFromHash = () => {
      const hash = window.location.hash;
      if (hash === "#about") {
        setActiveSection("about");
      } else if (hash === "#contact") {
        setActiveSection("contact");
      } else {
        setActiveSection("hero");
      }
    };

    updateFromHash();

    const handleScroll = () => {
      const scrollY = window.scrollY + 140;
      const contactEl = document.getElementById("contact");
      const aboutEl = document.getElementById("about");

      if (contactEl && scrollY >= contactEl.offsetTop) {
        setActiveSection("contact");
      } else if (aboutEl && scrollY >= aboutEl.offsetTop) {
        setActiveSection("about");
      } else {
        setActiveSection("hero");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("hashchange", updateFromHash);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("hashchange", updateFromHash);
    };
  }, [isHome, location.hash]);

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
    clearAdminClientPreview();
    navigate("/login");
  };

  const goHomeSection = (hash: string) => {
    const sectionName = hash.replace("#", "");
    setActiveSection(sectionName);
    if (isHome) {
      window.history.pushState(null, "", `/Home${hash}`);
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
    <>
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
              /* Admin Client View: Company name, Logged in dropdown, and Admin Dashboard button */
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
            ) : (
            /* Public Guest View */
            <Group gap="sm" align="center">
              {rightAction}

              {shouldShowJobGroups && (
                <Menu
                  shadow="md"
                  width={240}
                  position="bottom-end"
                  middlewares={{ flip: false, shift: true }}
                >
                  <Menu.Target>
                    <Button
                      size="sm"
                      className="btn-primary"
                      rightSection={<IconChevronDown size={14} />}
                    >
                      Job Groups
                    </Button>
                  </Menu.Target>
                  <Menu.Dropdown style={{ maxHeight: 340, overflowY: "auto" }}>
                    <Menu.Item
                      key="all-jobs"
                      fw={600}
                      onClick={() => navigate("/jobs")}
                    >
                      All Jobs
                    </Menu.Item>
                    <Menu.Divider />
                    {jobGroups.length > 0 ? (
                      jobGroups.map((group) => (
                        <Menu.Item
                          key={group}
                          onClick={() =>
                            navigate(`/jobs?group=${encodeURIComponent(group)}`)
                          }
                        >
                          {group}
                        </Menu.Item>
                      ))
                    ) : (
                      <Menu.Item disabled>No job groups found</Menu.Item>
                    )}
                  </Menu.Dropdown>
                </Menu>
              )}

              {shouldShowBack && (
                <Button
                  size="sm"
                  variant="outline"
                  color="green"
                  className="btn-outline-transparent-green"
                  style={{
                    borderColor: "#16A34A",
                    color: isBackHovered ? "#FFFFFF" : "#16A34A",
                    backgroundColor: isBackHovered ? "#16A34A" : "transparent",
                    transition: "all 0.2s ease",
                  }}
                  leftSection={<IconArrowLeft size={16} color={isBackHovered ? "#FFFFFF" : "#16A34A"} />}
                  onMouseEnter={() => setIsBackHovered(true)}
                  onMouseLeave={() => setIsBackHovered(false)}
                  onClick={handleBack}
                >
                  Back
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
            className={`nav-link ${isHome && (!activeSection || activeSection === "hero") ? "active" : ""}`}
            c={isHome && (!activeSection || activeSection === "hero") ? "#16A34A" : undefined}
            style={
              isHome && (!activeSection || activeSection === "hero")
                ? { color: "#16A34A", fontWeight: 700 }
                : undefined
            }
            onClick={() => goHomeSection("#hero")}
          >
            Home
          </Anchor>
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className={`nav-link ${isHome && activeSection === "about" ? "active" : ""}`}
            c={isHome && activeSection === "about" ? "#16A34A" : undefined}
            style={
              isHome && activeSection === "about"
                ? { color: "#16A34A", fontWeight: 700 }
                : undefined
            }
            onClick={() => goHomeSection("#about")}
          >
            About
          </Anchor>
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className={`nav-link ${isJobs ? "active" : ""}`}
            c={isJobs ? "#16A34A" : undefined}
            style={isJobs ? { color: "#16A34A", fontWeight: 700 } : undefined}
            onClick={handleGoJobs}
          >
            Jobs
          </Anchor>
          <Anchor
            component="button"
            size="sm"
            underline="never"
            className={`nav-link ${isHome && activeSection === "contact" ? "active" : ""}`}
            c={isHome && activeSection === "contact" ? "#16A34A" : undefined}
            style={
              isHome && activeSection === "contact"
                ? { color: "#16A34A", fontWeight: 700 }
                : undefined
            }
            onClick={() => goHomeSection("#contact")}
          >
            Contact
          </Anchor>
        </Group>
      </Container>
    </AppShell.Header>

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
            className="btn-modal-confirm"
            radius="md"
            w={100}
            onClick={() => {
              setLogoutModalOpened(false);
              handleLogout();
            }}
          >
            Log Out
          </Button>
          <Button
            className="btn-modal-cancel"
            radius="md"
            w={100}
            onClick={() => setLogoutModalOpened(false)}
          >
            Cancel
          </Button>
        </Group>
      </Stack>
    </Modal>
  </>
);
}
