import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  CloseButton,
  Container,
  Group,
  Loader,
  Modal,
  NumberInput,
  Paper,
  Progress,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  Title,
  TextInput,
  ActionIcon,
  Tooltip,
} from "@mantine/core";
import { useNavigate } from "react-router-dom";
import {
  IconAlertTriangle,
  IconArrowDown,
  IconArrowUp,
  IconSelector,
  IconMail,
  IconPackage,
  IconCopy,
  IconCheck,
  IconAlertCircle,
  IconArrowRight,
  IconLogout,
} from "@tabler/icons-react";
import type { CompanyPlanRow, PlanStatus } from "../types/Super";
import { createChiefRegistration, getSystemAdmin, clearSystemAdmin } from "../services/authService";

const API = "http://localhost:5000/api/super";

// Must match PACKAGE_LEVELS in the server's planService.ts
const PACKAGE_LEVELS = ["plan1", "plan2", "plan3"];

// Show a warning banner for active plans ending within this many days
const EXPIRY_WARNING_DAYS = 7;

const MS_PER_DAY = 86_400_000;

type SortField = "companyName" | "startDate" | "endDate" | "remainingDays";
type SortOrder = "asc" | "desc";

const STATUS_COLOR: Record<PlanStatus, string> = {
  Active: "green",
  Inactive: "gray",
  Expired: "red",
  "No plan": "yellow",
  Pending: "blue",
};

function formatDate(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "-";
}

function getSortValue(row: CompanyPlanRow, field: SortField): string | number | null {
  switch (field) {
    case "companyName":
      return row.companyName.toLowerCase();
    case "startDate":
      return row.startDate;
    case "endDate":
      return row.endDate;
    case "remainingDays":
      return row.remainingDays;
  }
}

// Same rule the server uses: extend from the current end date,
// or from today if the plan already expired (or does not exist yet).
function previewEndDate(row: CompanyPlanRow, addDays: number): string {
  const current = row.endDate ? new Date(row.endDate).getTime() : 0;
  const base = Math.max(current, Date.now());
  return new Date(base + addDays * MS_PER_DAY).toISOString().slice(0, 10);
}

interface SortableThProps {
  label: string;
  field: SortField;
  sortField: SortField;
  sortOrder: SortOrder;
  onSort: (field: SortField) => void;
}

function SortableTh({ label, field, sortField, sortOrder, onSort }: SortableThProps) {
  const isSorted = sortField === field;
  const Icon = !isSorted ? IconSelector : sortOrder === "asc" ? IconArrowUp : IconArrowDown;

  return (
    <Table.Th onClick={() => onSort(field)} style={{ cursor: "pointer", userSelect: "none" }}>
      <Group gap={4} wrap="nowrap">
        <span>{label}</span>
        <Icon size={14} color={isSorted ? "#16A34A" : "#94A3B8"} />
      </Group>
    </Table.Th>
  );
}

function SuperDashboard() {
  const navigate = useNavigate();
  const systemAdmin = getSystemAdmin();
  const [logoutModalOpened, setLogoutModalOpened] = useState(false);

  useEffect(() => {
    if (!getSystemAdmin()) {
      navigate("/system-admin/login");
    }
  }, [navigate]);

  const handleLogout = () => {
    clearSystemAdmin();
    navigate("/system-admin/login");
  };

  const [rows, setRows] = useState<CompanyPlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sortField, setSortField] = useState<SortField>("startDate");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  // Manage modal: which company is open + the form values
  const [selected, setSelected] = useState<CompanyPlanRow | null>(null);
  const [formActive, setFormActive] = useState(true);
  const [formDays, setFormDays] = useState<number | "">("");
  const [formPackage, setFormPackage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Set Package Level & Send Invitation Modal state
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePackageLevel, setInvitePackageLevel] = useState<string>("");
  const [inviting, setInviting] = useState(false);
  const [inviteProgress, setInviteProgress] = useState<number>(0);
  const [inviteStageText, setInviteStageText] = useState<string>("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [packageError, setPackageError] = useState<string | null>(null);
  const [createdInvitation, setCreatedInvitation] = useState<{
    email: string;
    packageLevel: number;
    sid: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleOpenInviteModal = () => {
    setEmailError(null);
    setPackageError(null);
    setCreatedInvitation(null);
    setInviteEmail("");
    setInvitePackageLevel("");
    setCopiedLink(false);
    setInviteModalOpen(true);
  };

  // Text-sensitive Gmail validation according to Google account specifications
  function validateGmail(email: string): string | null {
    const trimmed = email.trim();
    if (!trimmed) {
      return "Please enter the Chief Admin's Gmail address.";
    }
    if (!trimmed.includes("@")) {
      return "Please include an '@' in the email address.";
    }
    const parts = trimmed.split("@");
    if (parts.length !== 2) {
      return "Please enter a valid email address.";
    }
    const [username, domain] = parts;
    const lowerDomain = domain.toLowerCase();
    if (lowerDomain !== "gmail.com" && lowerDomain !== "googlemail.com") {
      return "Only valid Gmail accounts (@gmail.com) are allowed.";
    }
    if (username.length < 6 || username.length > 30) {
      return `Gmail username must be between 6 and 30 characters long (currently ${username.length}).`;
    }
    if (!/^[a-zA-Z0-9.]+$/.test(username)) {
      return "Gmail username can only contain letters (a-z), numbers (0-9), and periods (.).";
    }
    if (username.startsWith(".") || username.endsWith(".")) {
      return "Gmail username cannot begin or end with a period (.).";
    }
    if (username.includes("..")) {
      return "Gmail username cannot contain consecutive periods (..).";
    }
    return null;
  }

  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setPackageError(null);
    const cleanEmail = inviteEmail.trim().toLowerCase();

    // Text-sensitive Gmail validation
    const validationError = validateGmail(cleanEmail);
    if (validationError) {
      setEmailError(validationError);
      return;
    }
    if (!invitePackageLevel) {
      setPackageError("Please select a package level.");
      return;
    }

    setInviting(true);
    setInviteProgress(10);
    setInviteStageText("Connecting to Gmail SMTP server...");

    const startTime = Date.now();
    const progressTimer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      if (elapsed < 1600) {
        const p = 10 + (elapsed / 1600) * 25; // 10% -> 35%
        setInviteProgress(Math.min(35, p));
        setInviteStageText("Connecting & sending OTP code...");
      } else if (elapsed < 5500) {
        const p = 35 + ((elapsed - 1600) / 3900) * 40; // 35% -> 75%
        setInviteProgress(Math.min(75, p));
        setInviteStageText("Waiting for Google delivery verification...");
      } else if (elapsed < 8500) {
        const p = 75 + ((elapsed - 5500) / 3000) * 18; // 75% -> 93%
        setInviteProgress(Math.min(93, p));
        setInviteStageText("Checking mailbox existence via IMAP...");
      } else {
        setInviteProgress((prev) => Math.min(98, prev + 0.3));
        setInviteStageText("Finalizing verification...");
      }
    }, 150);

    try {
      const res = await createChiefRegistration(cleanEmail, Number(invitePackageLevel));
      clearInterval(progressTimer);
      setInviteProgress(100);
      setInviteStageText("Verified & invitation sent successfully!");
      await new Promise((r) => setTimeout(r, 400));

      setCreatedInvitation({
        email: res.email,
        packageLevel: res.packageLevel,
        sid: res.sid,
      });
      setInviteEmail("");
      setInvitePackageLevel("");
      loadCompanies();
    } catch (err: any) {
      setEmailError(err.message || "Failed to send invitation.");
    } finally {
      clearInterval(progressTimer);
      setInviting(false);
      setInviteProgress(0);
      setInviteStageText("");
    }
  };

  const handleCopyLink = (sid: string) => {
    const url = `${window.location.origin}/register?sid=${encodeURIComponent(sid)}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const loadCompanies = () => {
    setLoading(true);
    setLoadError(null);
    fetch(`${API}/companies`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.message ?? "Failed to load companies.");
        }
        return res.json();
      })
      .then((data: CompanyPlanRow[]) => setRows(data))
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Failed to load companies."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder(field === "companyName" ? "asc" : "desc");
    }
  };

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      const av = getSortValue(a, sortField);
      const bv = getSortValue(b, sortField);
      // Rows with no value (e.g. no plan yet) always go last
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [rows, sortField, sortOrder]);

  const expiringSoonCount = useMemo(
    () =>
      rows.filter(
        (r) => r.status === "Active" && r.remainingDays !== null && r.remainingDays <= EXPIRY_WARNING_DAYS
      ).length,
    [rows]
  );

  const openManage = (row: CompanyPlanRow) => {
    setSelected(row);
    setFormActive(row.status === "No plan" ? true : row.isActive);
    setFormDays("");
    setFormPackage(row.packageLvl);
    setModalError(null);
  };

  const closeManage = () => {
    if (saving) return;
    setSelected(null);
  };

  const handleSave = async () => {
    if (!selected) return;
    setModalError(null);

    const hasPlan = selected.status !== "No plan";
    const body: { isActive?: boolean; addDays?: number; packageLvl?: string } = {};

    // Send only what the super admin actually changed
    if (hasPlan && formActive !== selected.isActive) body.isActive = formActive;
    if (typeof formDays === "number" && formDays > 0) body.addDays = formDays;
    if (formPackage && formPackage !== selected.packageLvl) body.packageLvl = formPackage;

    if (!hasPlan) {
      // First plan for this company needs a package and a number of days
      if (!formPackage || !body.addDays) {
        setModalError("This company has no plan yet. Choose a package and enter the number of days.");
        return;
      }
      body.isActive = formActive;
    }

    if (Object.keys(body).length === 0) {
      setModalError("Nothing to change.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${API}/companies/${selected.companyId}/plan`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message ?? "Update failed.");
      }

      // The server returns the refreshed row (status and remaining days recalculated)
      const updated: CompanyPlanRow = await res.json();
      setRows((prev) => prev.map((r) => (r.companyId === updated.companyId ? updated : r)));
      setSelected(null);
    } catch (err) {
      console.log(err);
      setModalError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  };

  const hasPlan = selected ? selected.status !== "No plan" : false;
  const daysToAdd = typeof formDays === "number" ? formDays : 0;

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <Container size="xl" py={28}>
        <Group justify="space-between" align="center" mb={24} wrap="wrap" gap="md">
          <Box>
            <Title order={3} fw={700} c="#1E293B" style={{ fontSize: "1.25rem" }}>
              Super Admin Dashboard
            </Title>
            {systemAdmin && (
              <Text size="xs" c="#64748B" mt={2}>
                Logged in as <Text component="span" fw={600} c="#334155">{systemAdmin.name || systemAdmin.username}</Text>
              </Text>
            )}
          </Box>
          <Group gap="sm" align="center">
            <Button
              className="btn-primary"
              leftSection={<IconMail size={16} />}
              onClick={handleOpenInviteModal}
            >
              Set Package Level &amp; Send Invitation
            </Button>
            <Button
              variant="outline"
              color="red"
              leftSection={<IconLogout size={16} />}
              onClick={() => setLogoutModalOpened(true)}
              style={{
                borderColor: "#EF4444",
                color: "#EF4444",
              }}
            >
              Logout
            </Button>
          </Group>
        </Group>

        {expiringSoonCount > 0 && (
          <Alert
            icon={<IconAlertTriangle size={18} />}
            color="orange"
            variant="light"
            radius="md"
            mb="md"
            title="Subscriptions ending soon"
          >
            {expiringSoonCount} {expiringSoonCount === 1 ? "company's plan ends" : "companies' plans end"} within{" "}
            {EXPIRY_WARNING_DAYS} days. Add more days before they expire.
          </Alert>
        )}

        <Paper withBorder radius="md" p="md" bg="#FFFFFF" style={{ borderColor: "#E2E8F0" }}>
          {loading ? (
            <Group justify="center" py="xl">
              <Loader size="sm" />
            </Group>
          ) : loadError ? (
            <Stack align="center" py="xl" gap="sm">
              <Text c="red" size="sm">
                {loadError}
              </Text>
              <Button variant="default" onClick={loadCompanies}>
                Try again
              </Button>
            </Stack>
          ) : rows.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl" size="sm">
              No companies yet.
            </Text>
          ) : (
            <Table.ScrollContainer minWidth={900}>
              <Table withTableBorder withColumnBorders highlightOnHover verticalSpacing="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>#</Table.Th>
                    <SortableTh
                      label="Company Name"
                      field="companyName"
                      sortField={sortField}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <Table.Th>Email</Table.Th>
                    <Table.Th>Package</Table.Th>
                    <SortableTh
                      label="Start Date"
                      field="startDate"
                      sortField={sortField}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="End Date"
                      field="endDate"
                      sortField={sortField}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <SortableTh
                      label="Days Left"
                      field="remainingDays"
                      sortField={sortField}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <Table.Th>Status</Table.Th>
                    <Table.Th>Action</Table.Th>
                  </Table.Tr>
                </Table.Thead>

                <Table.Tbody>
                  {sortedRows.map((row, index) => {
                    const expiringSoon =
                      row.status === "Active" &&
                      row.remainingDays !== null &&
                      row.remainingDays <= EXPIRY_WARNING_DAYS;

                    return (
                      <Table.Tr key={row.companyId}>
                        <Table.Td>{index + 1}</Table.Td>
                        <Table.Td>
                          {row.status === "Pending" ? (
                            <Stack gap={4}>
                              <Text size="sm" fw={600} c="#1E293B">
                                Company Name:{" "}
                                <Text component="span" fw={500} c="dimmed">
                                  pending
                                </Text>
                              </Text>
                              <Text size="sm" fw={600} c="#1E293B">
                                Admin Name:{" "}
                                <Text
                                  component="span"
                                  fw={500}
                                  c={row.adminStatus === "created" ? "teal.7" : "dimmed"}
                                  title={row.adminName || undefined}
                                >
                                  {row.adminStatus === "created" ? "created" : "pending"}
                                </Text>
                              </Text>
                            </Stack>
                          ) : (
                            <Text size="sm" fw={600} c="#1E293B">
                              {row.companyName}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>{row.chiefAdminEmail ?? "-"}</Table.Td>
                        <Table.Td>{row.packageLvl ?? "-"}</Table.Td>
                        <Table.Td>{formatDate(row.startDate)}</Table.Td>
                        <Table.Td>{formatDate(row.endDate)}</Table.Td>
                        <Table.Td>
                          {row.remainingDays === null ? (
                            "-"
                          ) : (
                            <Text size="sm" fw={expiringSoon ? 700 : 400} c={expiringSoon ? "orange.7" : undefined}>
                              {Math.max(0, row.remainingDays)}
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Badge color={STATUS_COLOR[row.status]} variant="light">
                            {row.status}
                          </Badge>
                        </Table.Td>
                        <Table.Td>
                          <Button
                            size="xs"
                            variant="outline"
                            color={row.companyId <= 0 ? "gray" : "green"}
                            radius="md"
                            disabled={row.companyId <= 0}
                            onClick={() => openManage(row)}
                          >
                            {row.companyId <= 0 ? "Pending Setup" : "Manage"}
                          </Button>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
        </Paper>
      </Container>

      {/* Manage modal: active/inactive, add days, change package */}
      <Modal
        opened={selected !== null}
        onClose={closeManage}
        title={selected ? `Manage: ${selected.companyName}` : ""}
        centered
        radius="md"
      >
        {selected && (
          <Stack gap="md">
            {hasPlan ? (
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  Current status
                </Text>
                <Badge color={STATUS_COLOR[selected.status]} variant="light">
                  {selected.status}
                </Badge>
              </Group>
            ) : (
              <Alert color="yellow" variant="light" radius="md">
                This company has no plan yet. Choose a package and enter the number of days to start one.
              </Alert>
            )}

            <Switch
              label="Company active"
              description="When off, this company's chief admin and admins cannot log in. Their published jobs stay visible."
              checked={formActive}
              onChange={(e) => setFormActive(e.currentTarget.checked)}
              color="green"
            />

            <Select
              label="Package"
              placeholder="Select package"
              data={PACKAGE_LEVELS}
              value={formPackage}
              onChange={setFormPackage}
              allowDeselect={false}
              radius="md"
            />

            <NumberInput
              label={hasPlan ? "Add days" : "Number of days"}
              placeholder="e.g. 30"
              min={0}
              max={3650}
              allowDecimal={false}
              allowNegative={false}
              value={formDays}
              onChange={(val) => setFormDays(typeof val === "number" ? val : "")}
              description={
                hasPlan
                  ? `Current end date: ${formatDate(selected.endDate)}${daysToAdd > 0 ? `  →  New end date: ${previewEndDate(selected, daysToAdd)}` : ""
                  }`
                  : daysToAdd > 0
                    ? `Plan would end on ${previewEndDate(selected, daysToAdd)}`
                    : undefined
              }
              radius="md"
            />

            {modalError && (
              <Text c="red" size="sm">
                {modalError}
              </Text>
            )}

            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={closeManage} disabled={saving} radius="md">
                Cancel
              </Button>
              <Button color="green" onClick={handleSave} loading={saving} radius="md">
                Save
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* Set Package Level & Send Invitation Modal */}
      <Modal
        opened={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title={
          <Group gap="xs">
            <IconPackage size={20} color="#16A34A" />
            <Text fw={700} size="md" c="#1E293B">
              Set Package Level &amp; Send Invitation
            </Text>
          </Group>
        }
        centered
        radius="md"
        size="md"
      >
        <Stack gap="md">
          <Text size="xs" c="dimmed">
            Enter the Chief Admin's email address and specify the charged package duration. The registration
            link and OTP verification code will be dispatched directly to their email.
          </Text>

          {createdInvitation && (
            <Alert
              icon={<IconCheck size={18} />}
              color="green"
              radius="md"
            >
              <Text size="sm" c="#15803D" fw={600}>
                Success! Invitation sent.
              </Text>
            </Alert>
          )}

          <form onSubmit={handleSendInvitation} noValidate>
            <Stack gap="md">
              <TextInput
                label="Chief Admin Gmail Address"
                placeholder="e.g. chiefadmin@gmail.com"
                type="email"
                value={inviteEmail}
                error={emailError ? emailError : undefined}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                required
                leftSection={<IconMail size={16} color="#94A3B8" />}
                rightSection={
                  inviteEmail ? (
                    <CloseButton
                      aria-label="Clear email"
                      size="sm"
                      onClick={() => {
                        setInviteEmail("");
                        if (emailError) setEmailError(null);
                      }}
                    />
                  ) : null
                }
              />

              <Select
                label="Package Level (Duration)"
                placeholder="Select package duration"
                value={invitePackageLevel || null}
                error={packageError ? packageError : undefined}
                onChange={(val) => {
                  setInvitePackageLevel(val || "");
                  if (packageError) setPackageError(null);
                }}
                data={[
                  { value: "30", label: "30 Days (Standard Package - plan1)" },
                  { value: "60", label: "60 Days (Extended Package - plan2)" },
                  { value: "90", label: "90 Days (Quarterly Package - plan3)" },
                ]}
                required
                leftSection={<IconPackage size={16} color="#94A3B8" />}
              />

              {inviting && (
                <Paper withBorder p="sm" radius="md" bg="#F8FAFC" style={{ borderColor: "#E2E8F0" }}>
                  <Stack gap={6}>
                    <Group justify="space-between" align="center">
                      <Group gap={6} align="center">
                        <Loader size={14} color="green" />
                        <Text size="xs" fw={600} c="#16A34A">
                          {inviteStageText}
                        </Text>
                      </Group>
                      <Text size="xs" fw={700} c="#64748B">
                        {Math.round(inviteProgress)}%
                      </Text>
                    </Group>
                    <Progress
                      value={inviteProgress}
                      animated
                      striped
                      color="green"
                      radius="xl"
                      size="sm"
                    />
                  </Stack>
                </Paper>
              )}

              <Group justify="flex-end" mt="sm">
                <Button variant="default" onClick={() => setInviteModalOpen(false)} disabled={inviting}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={inviting}
                  className="btn-primary"
                  leftSection={inviting ? <Loader size={16} color="white" /> : undefined}
                  rightSection={!inviting ? <IconArrowRight size={16} /> : undefined}
                >
                  {inviting ? "Verifying & Sending..." : "Confirm & Send Invitation"}
                </Button>
              </Group>
            </Stack>
          </form>
        </Stack>
      </Modal>

      {/* Logout Confirmation Modal */}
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
            Are you sure you want to log out from Super Admin?
          </Text>
          <Group justify="center" gap="md" w="100%">
            <Button
              color="red"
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
              variant="default"
              radius="md"
              w={100}
              onClick={() => setLogoutModalOpened(false)}
            >
              Cancel
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
}

export default SuperDashboard;