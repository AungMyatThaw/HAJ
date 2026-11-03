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
  SegmentedControl,
  Paper,
  Progress,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
  ActionIcon,
  Tooltip,
} from "@mantine/core";
import { useNavigate } from "react-router-dom";
import {
  IconAlertTriangle,
  IconArrowDown,
  IconArrowsSort,
  IconArrowUp,
  IconSearch,
  IconTrash,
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

// The 4 choices shown in the Manage modal.
// packageLvl must match PACKAGE_LEVELS in the server's planService.ts
// NOTE: these are placeholders, change them to your real combinations.
const PLAN_OPTIONS = [
  { value: "plan1-30", label: "plan 1 - 30 days", packageLvl: "plan1", days: 30 },
  { value: "plan2-90", label: "plan 2 - 90 days", packageLvl: "plan2", days: 90 },
  { value: "plan3-180", label: "plan 3 - 180 days", packageLvl: "plan3", days: 180 },
  { value: "plan3-360", label: "plan 3 - 360 days", packageLvl: "plan3", days: 360 },
];

// Active plans with this many days left or fewer (down to 1) are shown in orange.
// 0 days left and everything after expiry is shown in red.
const ORANGE_MAX_DAYS = 19;

// A company can only be deleted after its plan has been expired this long.
// The server must enforce the same number.
const DELETE_AFTER_EXPIRED_DAYS = 90;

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

// Midnight of a calendar day, as a number, so two dates can be compared by day
function startOfDay(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

// Whole calendar days from today to the end date.
// Positive = days left, 0 = ends today, negative = expired (-12 = expired 12 days ago).
// null = no plan.
function calendarDaysLeft(endDate: string | null): number | null {
  if (!endDate) return null;
  const end = new Date(endDate);
  if (isNaN(end.getTime())) return null;
  return Math.round((startOfDay(end) - startOfDay(new Date())) / MS_PER_DAY);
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
      return calendarDaysLeft(row.endDate);
  }
}

// Same rule the server uses: extend from the current end date,
// or from today if the plan already expired (or does not exist yet).
function previewEndDate(row: CompanyPlanRow, addDays: number): string {
  const current = row.endDate ? new Date(row.endDate).getTime() : 0;
  const base = Math.max(current, Date.now());
  return new Date(base + addDays * MS_PER_DAY).toISOString().slice(0, 10);
}

// True when the plan's end date has already passed. Adding a plan then starts a
// new period: the start date is replaced with today.
function isExpiredNow(row: CompanyPlanRow): boolean {
  return !!row.endDate && new Date(row.endDate).getTime() < Date.now();
}

// How many full days ago the plan ended. null = no plan or not expired yet.
function daysSinceExpired(row: CompanyPlanRow): number | null {
  if (!row.endDate) return null;
  const diff = Math.floor((Date.now() - new Date(row.endDate).getTime()) / MS_PER_DAY);
  return diff > 0 ? diff : null;
}

function canDelete(row: CompanyPlanRow): boolean {
  const days = daysSinceExpired(row);
  return days !== null && days >= DELETE_AFTER_EXPIRED_DAYS;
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

  return (
    <Table.Th onClick={() => onSort(field)} style={{ cursor: "pointer", userSelect: "none" }}>
      <Group gap={6} align="center" wrap="nowrap" style={{ display: "inline-flex" }}>
        <span>{label}</span>
        <Box style={{ display: "inline-flex", alignItems: "center" }}>
          {isSorted ? (
            sortOrder === "asc" ? (
              <IconArrowUp size={15} stroke={2.5} color="#FFFFFF" />
            ) : (
              <IconArrowDown size={15} stroke={2.5} color="#FFFFFF" />
            )
          ) : (
            <IconArrowsSort size={15} stroke={1.8} style={{ opacity: 0.65, color: "#FFFFFF" }} />
          )}
        </Box>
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

  // Search text (matches company name or chief admin email)
  const [filterSearch, setFilterSearch] = useState("");

  // Manage modal: which company is open + the form values
  const [selected, setSelected] = useState<CompanyPlanRow | null>(null);
  const [formActive, setFormActive] = useState(true);
  const [formOption, setFormOption] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Delete: the super admin must type the company name to enable the button
  const [showDelete, setShowDelete] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);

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

  // Filter first, then sort the filtered rows
  const filteredRows = useMemo(() => {
    const term = filterSearch.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (r) =>
        r.companyName.toLowerCase().includes(term) ||
        (r.chiefAdminEmail ?? "").toLowerCase().includes(term)
    );
  }, [rows, filterSearch]);

  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      const av = getSortValue(a, sortField);
      const bv = getSortValue(b, sortField);
      // Rows with no value (e.g. no plan yet) always go last
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [filteredRows, sortField, sortOrder]);

  // Active plans ending within ORANGE_MAX_DAYS (0 to 19 days left).
  // Counts all companies, not just the filtered ones.
  const expiringSoonCount = useMemo(
    () =>
      rows.filter((r) => {
        const left = calendarDaysLeft(r.endDate);
        return r.status === "Active" && left !== null && left >= 0 && left <= ORANGE_MAX_DAYS;
      }).length,
    [rows]
  );

  const openManage = (row: CompanyPlanRow) => {
    setSelected(row);
    setFormActive(row.status === "No plan" ? true : row.isActive);
    setFormOption(null);
    setShowDelete(false);
    setDeleteText("");
    setModalError(null);
  };

  const closeManage = () => {
    if (saving || deleting) return;
    setSelected(null);
  };

  const handleSave = async () => {
    if (!selected) return;
    setModalError(null);

    const hasPlan = selected.status !== "No plan";
    const option = PLAN_OPTIONS.find((o) => o.value === formOption);
    const body: { isActive?: boolean; addDays?: number; packageLvl?: string } = {};

    // Send only what the super admin actually changed
    if (hasPlan && formActive !== selected.isActive) body.isActive = formActive;
    if (option) {
      body.addDays = option.days;
      body.packageLvl = option.packageLvl;
    }

    if (!hasPlan) {
      // First plan for this company needs one of the plan options
      if (!option) {
        setModalError("This company has no plan yet. Choose a plan.");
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

  const handleDelete = async () => {
    if (!selected) return;
    // Double check on the client; the server checks again
    if (!canDelete(selected) || deleteText !== selected.companyName) return;

    setModalError(null);
    setDeleting(true);
    try {
      const res = await fetch(`${API}/companies/${selected.companyId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.message ?? "Delete failed.");
      }

      const deletedId = selected.companyId;
      setRows((prev) => prev.filter((r) => r.companyId !== deletedId));
      setSelected(null);
    } catch (err) {
      console.log(err);
      setModalError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeleting(false);
    }
  };

  const hasPlan = selected ? selected.status !== "No plan" : false;
  const selectedOption = PLAN_OPTIONS.find((o) => o.value === formOption);
  const daysToAdd = selectedOption?.days ?? 0;
  const deletable = selected ? canDelete(selected) : false;
  const expiredDays = selected ? daysSinceExpired(selected) : null;
  const expiredNow = selected ? isExpiredNow(selected) : false;
  const todayText = new Date().toISOString().slice(0, 10);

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

        <TextInput
          className="admin-filter-control"
          placeholder="Search by company or email"
          value={filterSearch}
          onChange={(e) => setFilterSearch(e.currentTarget.value)}
          size="sm"
          radius="md"
          mb="md"
          leftSection={<IconSearch size={14} color="#94A3B8" />}
          styles={{ input: { borderColor: "#CBD5E1" }, root: { maxWidth: 320 } }}
        />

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
            {ORANGE_MAX_DAYS} days. Add more days before they expire.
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
          ) : sortedRows.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl" size="sm">
              No companies match your search.
            </Text>
          ) : (
            <Table.ScrollContainer minWidth={900}>
              <Table
                withTableBorder
                withColumnBorders
                highlightOnHover
                verticalSpacing="sm"
                styles={{ th: { backgroundColor: "#16A34A", color: "#FFFFFF" } }}
              >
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
                    // left: positive = days left, 0 = ends today, negative = expired
                    const left = calendarDaysLeft(row.endDate);
                    const isRed = left !== null && left <= 0;
                    const isOrange =
                      !isRed && left !== null && left <= ORANGE_MAX_DAYS && row.status === "Active";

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
                          {left === null ? (
                            "-"
                          ) : (
                            <Tooltip
                              label={`${Math.abs(left)} days overdue`}
                              withArrow
                              position="top"
                            >
                              <Text
                                size="sm"
                                fw={isRed || isOrange ? 700 : 400}
                                c={isRed ? "red.7" : isOrange ? "orange.7" : undefined}
                              >
                                {Math.abs(left)}
                              </Text>
                          </Tooltip>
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

      {/* Manage modal: active/inactive, choose plan, delete (only after long expiry) */}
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
                This company has no plan yet. Choose a plan to start one.
              </Alert>
            )}

            <Switch
              label="Company active"
              description="When off, this company's chief admin and admins cannot log in. Their published jobs stay visible."
              checked={formActive}
              onChange={(e) => setFormActive(e.currentTarget.checked)}
              color="green"
            />

            <div>
              <Text size="sm" fw={500} mb={4}>
                {hasPlan ? "Add plan" : "Choose plan"}
              </Text>
              <Select
                w="100%"
                color="green"
                placeholder="Select a plan"
                value={formOption ?? ""}
                onChange={setFormOption}
                data={PLAN_OPTIONS.map((o) => ({
                  value: o.value,
                  label: o.label,
                }))}
              />
              <Text size="xs" c="dimmed" mt={6}>
                {hasPlan
                  ? `Current end date: ${formatDate(selected.endDate)}${
                      daysToAdd > 0
                        ? `  →  New end date: ${previewEndDate(selected, daysToAdd)}${
                            expiredNow ? `  |  New start date: ${todayText}` : ""
                          }`
                        : ""
                    }`
                  : daysToAdd > 0
                    ? `Plan would end on ${previewEndDate(selected, daysToAdd)}`
                    : ""}
              </Text>
            </div>

            {/* Delete section: only for companies expired for DELETE_AFTER_EXPIRED_DAYS or more */}
            {deletable && (
              <Paper withBorder p="sm" radius="md" style={{ borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" }}>
                <Text size="sm" fw={600} c="red.8">
                  Delete company
                </Text>
                <Text size="xs" c="dimmed" mt={2}>
                  Plan expired {expiredDays} days ago.
                </Text>

                {!showDelete ? (
                  <Button
                    mt="sm"
                    variant="outline"
                    color="red"
                    size="xs"
                    radius="md"
                    leftSection={<IconTrash size={14} />}
                    onClick={() => setShowDelete(true)}
                    disabled={saving}
                  >
                    Delete this company
                  </Button>
                ) : (
                  <Stack gap="xs" mt="sm">
                    <Text size="xs" c="red.8">
                      This permanently deletes the company and all of its data: images, addresses, chief admin,
                      admins, job posts and applicants' CVs. This cannot be undone.
                    </Text>
                    <TextInput
                      size="xs"
                      radius="md"
                      label={`Type "${selected.companyName}" to confirm`}
                      value={deleteText}
                      onChange={(e) => setDeleteText(e.currentTarget.value)}
                      disabled={deleting}
                    />
                    <Group gap="xs">
                      <Button
                        color="red"
                        size="xs"
                        radius="md"
                        onClick={handleDelete}
                        loading={deleting}
                        disabled={deleteText !== selected.companyName}
                      >
                        Delete permanently
                      </Button>
                      <Button
                        variant="default"
                        size="xs"
                        radius="md"
                        onClick={() => {
                          setShowDelete(false);
                          setDeleteText("");
                        }}
                        disabled={deleting}
                      >
                        Cancel
                      </Button>
                    </Group>
                  </Stack>
                )}
              </Paper>
            )}

            {modalError && (
              <Text c="red" size="sm">
                {modalError}
              </Text>
            )}

            <Group justify="flex-end" mt="xs">
              <Button variant="default" onClick={closeManage} disabled={saving || deleting} radius="md">
                Cancel
              </Button>
              <Button color="green" onClick={handleSave} loading={saving} disabled={deleting} radius="md">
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