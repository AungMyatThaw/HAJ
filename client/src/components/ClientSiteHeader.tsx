import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  AppShell,
  Anchor,
  Container,
  Group,
  Box,
  Text,
  Button,
  Modal,
  Stack,
  Popover,
} from "@mantine/core";
import { IconLayoutDashboard, IconArrowLeft, IconChevronDown, IconUser, IconLogout, IconInfoCircle } from "@tabler/icons-react";
import {
  getCurrentAdmin,
  clearCurrentAdmin,
  clearAdminClientPreview,
} from "../utils/auth";
import { getCompanyById, getCompanyPlan } from "../services/companyService";
import type { PlanInfo } from "../services/companyService";
import { isChiefAdminUser } from "../utils/adminCheck";
import packagePlansData from "../data/packagePlans.json";

interface ClientSiteHeaderProps {
  showBrowseJobs?: boolean;
  showJobGroups?: boolean;
  showLogin?: boolean;
  showLoginButton?: boolean;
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
  showLogin,
  showLoginButton,
  showBackButton,
  onBack,
  rightAction,
}: ClientSiteHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const admin = getCurrentAdmin();
  const isHome = location.pathname === "/" || location.pathname.toLowerCase() === "/home";
  const isJobs = location.pathname.toLowerCase().startsWith("/jobs");
  const isJobPage = location.pathname.toLowerCase() === "/jobs";
  const isCompanies = location.pathname.toLowerCase().startsWith("/companies");
  const isJobDetailsPage =
    location.pathname.toLowerCase().startsWith("/jobs/") &&
    location.pathname.toLowerCase() !== "/jobs";

  const shouldShowBack =
    showBackButton !== undefined ? showBackButton : isJobPage;
  const shouldShowLogin =
    showLoginButton !== undefined
      ? showLoginButton
      : showLogin !== undefined
      ? showLogin
      : showJobGroups !== undefined
      ? showJobGroups
      : isHome;

  const [isBackHovered, setIsBackHovered] = useState(false);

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
        navigate("/");
      }
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  const [activeSection, setActiveSection] = useState<string>(() => {
    if (location.pathname === "/" || location.pathname.toLowerCase() === "/home") {
      if (location.hash === "#about") return "about";
      if (location.hash === "#contact") return "contact";
      return "hero";
    }
    return "";
  });

  const [companyName, setCompanyName] = useState<string>("");
  const [logoutModalOpened, setLogoutModalOpened] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [planInfo, setPlanInfo] = useState<PlanInfo | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isChief = isChiefAdminUser(admin);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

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

  // Fetch plan info for chief admins — auto-sync on mount, window focus, and every 4s
  const fetchPlan = useCallback(() => {
    if (!isChief || !admin?.companyId || Number(admin.companyId) <= 0) return;
    getCompanyPlan(Number(admin.companyId))
      .then((info) => setPlanInfo(info))
      .catch(() => setPlanInfo(null));
  }, [isChief, admin?.companyId]);

  useEffect(() => {
    fetchPlan();
    const handleFocus = () => fetchPlan();
    window.addEventListener("focus", handleFocus);
    const interval = setInterval(fetchPlan, 4000);
    return () => {
      window.removeEventListener("focus", handleFocus);
      clearInterval(interval);
    };
  }, [fetchPlan]);

  const handleLogout = () => {
    clearCurrentAdmin();
    clearAdminClientPreview();
    navigate("/login");
  };

  const goHomeSection = (hash: string) => {
    const sectionName = hash.replace("#", "");
    setActiveSection(sectionName);
    if (isHome) {
      window.history.pushState(null, "", `${location.pathname === "/" ? "" : location.pathname}${hash}`);
      scrollToHash(hash);
      return;
    }
    navigate(`/${hash}`);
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
    navigate("/");
  };

  const handleGoJobs = () => {
    navigate("/jobs");
  };

  const handleGoCompanies = () => {
    navigate("/companies");
  }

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
              /* Admin Client View — user icon + dropdown + plan badge (chief only) */
              <Group gap={10} align="center">
                {/* Plan mini-card with rollover breakdown — Chief Admin only */}
                {isChief && planInfo?.hasPlan && planInfo.isActive && (() => {
                  let days = planInfo.daysLeft ?? 0;
                  if (planInfo.endDate) {
                    const m = String(planInfo.endDate).match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
                    const endUTC = m
                      ? Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10))
                      : (() => {
                          const d = new Date(planInfo.endDate);
                          return isNaN(d.getTime()) ? null : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
                        })();
                    if (endUTC !== null) {
                      const now = new Date();
                      const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
                      days = Math.abs(Math.round((endUTC - todayUTC) / 86400000));
                    }
                  }
                  const matchedPlan = packagePlansData.find(
                    (p) => p.packageLvl.toLowerCase().replace(/\s+/g, "") === (planInfo.packageLvl ?? "").toLowerCase().replace(/\s+/g, "")
                  );
                  const packageDays = planInfo.totalDays ?? (matchedPlan ? matchedPlan.days : 30);
                  const packageDescription = matchedPlan?.description || `${packageDays} Days Package`;
                  const rolloverDays = Math.max(0, days - packageDays);
                  const maxPeriod = Math.max(packageDays, days);
                  const pct = Math.max(0, Math.min(100, (days / maxPeriod) * 100));
                  const formattedEndDate = planInfo.endDate
                    ? new Date(planInfo.endDate).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })
                    : "-";
                  const packageLvl = planInfo.packageLvl || "Plan";
                  const planColor =
                    days <= 10
                      ? "#DC2626"
                      : days <= 20
                      ? "#D97706"
                      : "#16A34A";

                  return (
                    <Popover width={290} position="bottom-end" withArrow shadow="md">
                      <Popover.Target>
                        <div
                          role="button"
                          tabIndex={0}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            background: "#F8FAFC",
                            border: "1px solid #E2E8F0",
                            borderRadius: 8,
                            padding: "5px 10px 6px",
                            cursor: "pointer",
                            transition: "border-color 0.15s, background 0.15s",
                          }}
                          onMouseEnter={(e) => ((e.currentTarget as HTMLDivElement).style.borderColor = "#CBD5E1")}
                          onMouseLeave={(e) => ((e.currentTarget as HTMLDivElement).style.borderColor = "#E2E8F0")}
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                              <Text size="xs" fw={700} c="#16A34A" style={{ fontSize: 11 }}>
                                {packageLvl}
                              </Text>
                              <Text size="xs" c="#94A3B8" style={{ fontSize: 10 }}>
                                •
                              </Text>
                              <Text fw={700} c="#1E293B" style={{ lineHeight: 1, fontSize: 11 }}>
                                {days} Days Left
                              </Text>
                            </div>
                            {/* Progress bar */}
                            <div
                              style={{
                                height: 4,
                                borderRadius: 99,
                                background: "#E2E8F0",
                                overflow: "hidden",
                                width: 105,
                              }}
                            >
                              <div
                                style={{
                                  height: "100%",
                                  width: `${pct}%`,
                                  borderRadius: 99,
                                  background: planColor,
                                  transition: "width 0.4s ease, background 0.3s ease",
                                }}
                              />
                            </div>
                          </div>
                          <IconInfoCircle size={14} color="#94A3B8" style={{ flexShrink: 0 }} />
                        </div>
                      </Popover.Target>

                      <Popover.Dropdown style={{ padding: "14px 16px" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {/* Package Plan & Expiration Date */}
                          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <Text size="sm" fw={700} c="#1E293B" style={{ fontSize: 13 }}>
                              {packageLvl} ({packageDescription})
                            </Text>
                            <Text size="xs" c="#64748B" style={{ fontSize: 12 }}>
                              Expires on: <strong>{formattedEndDate}</strong>
                            </Text>
                          </div>

                          <div style={{ borderTop: "1px solid #F1F5F9" }} />

                          {/* Days Count */}
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <Text size="xs" c="#64748B" style={{ fontSize: 12 }}>
                              Total Days Remaining:
                            </Text>
                            <Text size="sm" fw={800} c={planColor} style={{ fontSize: 13 }}>
                              {days} Days
                            </Text>
                          </div>

                          {/* Rollover notice if days > package days */}
                          {rolloverDays > 0 ? (
                            <div
                              style={{
                                background: "#F0FDF4",
                                border: "1px solid #BBF7D0",
                                borderRadius: 6,
                                padding: "8px 10px",
                              }}
                            >
                              <Text size="xs" c="#166534" style={{ lineHeight: 1.45, fontSize: 11 }}>
                                💡 <strong>Days Rolled Over:</strong> +{rolloverDays} unused days from your previous plan were added to your new {packageDays}-day package.
                              </Text>
                            </div>
                          ) : (
                            <div
                              style={{
                                background: "#F8FAFC",
                                border: "1px solid #E2E8F0",
                                borderRadius: 6,
                                padding: "8px 10px",
                              }}
                            >
                              <Text size="xs" c="#64748B" style={{ lineHeight: 1.45, fontSize: 11 }}>
                                Standard package validity ({packageDays} days).
                              </Text>
                            </div>
                          )}
                        </div>
                      </Popover.Dropdown>
                    </Popover>
                  );
                })()}

                {/* User icon button + dropdown */}
                <div ref={dropdownRef} style={{ position: "relative" }}>
                  <button
                    id="client-admin-user-menu-btn"
                    onClick={() => setDropdownOpen((v) => !v)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      background: "none",
                      border: "1px solid #E2E8F0",
                      borderRadius: 20,
                      padding: "4px 10px 4px 6px",
                      cursor: "pointer",
                      transition: "background 0.15s",
                    }}
                    onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = "#F8FAFC")}
                    onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = "none")}
                  >
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: "#E8F5E9",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <IconUser size={14} color="#16A34A" />
                    </div>
                    <IconChevronDown
                      size={13}
                      color="#94A3B8"
                      style={{
                        transform: dropdownOpen ? "rotate(180deg)" : "rotate(0deg)",
                        transition: "transform 0.2s",
                        flexShrink: 0,
                      }}
                    />
                  </button>

                  {dropdownOpen && (
                    <div
                      style={{
                        position: "absolute",
                        top: "calc(100% + 6px)",
                        right: 0,
                        background: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 16,
                        boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
                        minWidth: 200,
                        zIndex: 1000,
                        overflow: "hidden",
                      }}
                    >
                      {/* Identity section */}
                      <div style={{ padding: "12px 16px 10px", borderBottom: "1px solid #F1F5F9" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: "50%",
                              background: "#E8F5E9",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            <IconUser size={17} color="#16A34A" />
                          </div>
                          <div>
                            <Text size="sm" fw={700} c="#1E293B" style={{ lineHeight: 1.3 }}>
                              {admin?.username ?? "Admin"}
                            </Text>
                            {companyName && (
                              <Text size="xs" c="#64748B" style={{ lineHeight: 1.3 }}>
                                {companyName}
                              </Text>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Navigation items */}
                      <div style={{ padding: "6px 0" }}>
                        <button
                          id="client-admin-dropdown-dashboard"
                          onClick={() => {
                            setDropdownOpen(false);
                            clearAdminClientPreview();
                            navigate("/dashboard");
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 16px",
                            background: "none",
                            border: "none",
                            textAlign: "left",
                            cursor: "pointer",
                            fontSize: 13,
                            fontWeight: 500,
                            color: "#1E293B",
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            transition: "background 0.12s",
                          }}
                          onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = "#F8FAFC")}
                          onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = "none")}
                        >
                          <IconLayoutDashboard size={15} color="#64748B" />
                          Admin Dashboard
                        </button>
                      </div>

                      {/* Logout */}
                      <div style={{ borderTop: "1px solid #F1F5F9", padding: "6px 0" }}>
                        <button
                          id="client-admin-dropdown-logout"
                          onClick={() => {
                            setDropdownOpen(false);
                            setLogoutModalOpened(true);
                          }}
                          style={{
                            width: "100%",
                            padding: "9px 16px",
                            background: "none",
                            border: "none",
                            textAlign: "left",
                            cursor: "pointer",
                            fontSize: 13,
                            fontWeight: 500,
                            color: "#DC2626",
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            transition: "background 0.12s",
                          }}
                          onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.background = "#FEF2F2")}
                          onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.background = "none")}
                        >
                          <IconLogout size={15} color="#DC2626" />
                          Logout
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </Group>
            ) : (
            /* Public Guest View */
            <Group gap="sm" align="center">
              {rightAction}

              {shouldShowLogin && (
                <Button
                  size="sm"
                  className="btn-primary"
                  onClick={() => navigate("/login")}
                >
                  Login
                </Button>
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
            className={`nav-link ${isCompanies ? "active" : ""}`}
            c={isCompanies ? "#16A34A" : undefined}
            style={isCompanies ? { color: "#16A34A", fontWeight: 700 } : undefined}
            onClick={handleGoCompanies}
          >
            Companies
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
