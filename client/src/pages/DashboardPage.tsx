import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Container,
  Title,
  Text,
  Button,
  Group,
  Box,
  Modal,
  TextInput,
  PasswordInput,
  Alert,
  Stack,
  Table,
  Badge,
  Switch,
  Radio,
  Paper,
  Select,
  ActionIcon,
  Tooltip,
  Center,
  Tabs,
} from "@mantine/core";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconRefresh,
  IconSearch,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconSitemap,
  IconKey,
  IconTrash,
  IconX,
  IconFileZip,
  IconCheck,
} from "@tabler/icons-react";
import { getJobOverview, updateJobStatus, deleteJobPost, type AdminJobOverviewItem } from "../services/jobService";
import { getCurrentAdmin } from "../utils/auth";
import AdminSiteHeader from "../components/AdminSiteHeader";
import {
  getAdmins,
  getJobGroups,
  createJobGroup,
  createAdminUser,
  updateAdminJobGroups,
  resetAdminPassword,
  deleteAdminUser,
  type AdminUser,
} from "../services/authService";

const PAGE_SIZE_OPTIONS = ["5", "10", "20", "50", "100"];

function getPaginationRange(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", total];
  }
  if (current >= total - 3) {
    return [1, "ellipsis", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [activeTab, setActiveTab] = useState<string>("jobs");

  // ── Job Posts State ───────────────────────────────────
  const [jobPosts, setJobPosts] = useState<AdminJobOverviewItem[]>([]);
  const [filterGroup, setFilterGroup] = useState<string | null>(null);
  const [filterSearch, setFilterSearch] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [filterStatus, setFilterStatus] = useState<string | null>(null);

  // ── Pagination state ──────────────────────────────────
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState("10");
  const [goToInput, setGoToInput] = useState("");

  // ── Delete confirmation (Job) ─────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<AdminJobOverviewItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [cvDownloaded, setCvDownloaded] = useState(false);

  // ── Reactivate modal (Job) ────────────────────────────
  const [reactivateOpened, setReactivateOpened] = useState(false);
  const [targetJob, setTargetJob] = useState<AdminJobOverviewItem | null>(null);
  const [dateChoice, setDateChoice] = useState<"current" | "new">("current");
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [reactivating, setReactivating] = useState(false);

  // ── Admin Management State ────────────────────────────
  const [adminsList, setAdminsList] = useState<AdminUser[]>([]);
  const [allJobGroups, setAllJobGroups] = useState<string[]>([]);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminFilterJobGroups, setAdminFilterJobGroups] = useState<string[]>([]);
  const [selectedAdminFilterGroup, setSelectedAdminFilterGroup] = useState<string | null>(null);

  // Modals state
  const [createAdminOpened, setCreateAdminOpened] = useState(false);
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminSelectedGroup, setNewAdminSelectedGroup] = useState<string | null>(null);
  const [newAdminGroups, setNewAdminGroups] = useState<string[]>([]);
  const [createAdminError, setCreateAdminError] = useState<string | null>(null);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const [createGroupOpened, setCreateGroupOpened] = useState(false);
  const [newJobGroupName, setNewJobGroupName] = useState("");
  const [createGroupError, setCreateGroupError] = useState<string | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);

  const [assignedGroupsOpened, setAssignedGroupsOpened] = useState(false);
  const [selectedAdminForGroups, setSelectedAdminForGroups] = useState<AdminUser | null>(null);
  const [editingAssignedGroups, setEditingAssignedGroups] = useState<string[]>([]);
  const [selectedGroupToAdd, setSelectedGroupToAdd] = useState<string | null>(null);
  const [savingAssignedGroups, setSavingAssignedGroups] = useState(false);

  const [resetPasswordOpened, setResetPasswordOpened] = useState(false);
  const [selectedAdminForPassword, setSelectedAdminForPassword] = useState<AdminUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetPasswordError, setResetPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteAdminOpened, setDeleteAdminOpened] = useState(false);
  const [selectedAdminForDelete, setSelectedAdminForDelete] = useState<AdminUser | null>(null);
  const [deletingAdminUser, setDeletingAdminUser] = useState(false);

  const isChiefAdmin = useMemo(() => {
    if (!admin) return false;
    return (
      admin.role === "chief" ||
      admin.username?.toLowerCase() === "chiefadmin" ||
      admin.companyId === 0
    );
  }, [admin]);

  const fetchJobData = (currentAdminUser: AdminUser) => {
    const isChief =
      currentAdminUser.role === "chief" ||
      currentAdminUser.username?.toLowerCase() === "chiefadmin" ||
      currentAdminUser.companyId === 0;

    const assigned = !isChief && currentAdminUser.assignedJobGroups && currentAdminUser.assignedJobGroups.length > 0
      ? currentAdminUser.assignedJobGroups
      : undefined;

    getJobOverview(currentAdminUser.companyId || undefined, assigned)
      .then((data) => {
        if (!isChief && currentAdminUser.assignedJobGroups && currentAdminUser.assignedJobGroups.length > 0) {
          const allowedGroups = new Set(currentAdminUser.assignedJobGroups);
          setJobPosts(data.filter((j) => allowedGroups.has(j.group)));
        } else {
          setJobPosts(data);
        }
      })
      .catch((err) => console.error("Error loading job overview:", err));
  };

  const fetchAdminManagementData = () => {
    getAdmins()
      .then((data) => setAdminsList(data))
      .catch((err) => console.error("Error loading admins:", err));

    getJobGroups()
      .then((data) => setAllJobGroups(data))
      .catch((err) => console.error("Error loading job groups:", err));
  };

  useEffect(() => {
    const currentAdmin = getCurrentAdmin();
    if (!currentAdmin) {
      navigate("/login");
    } else {
      setAdmin(currentAdmin);
      fetchJobData(currentAdmin);
      fetchAdminManagementData();
    }
  }, [navigate]);

  // ── Available Job Groups for Dropdown ─────────────────
  const availableJobGroupOptions = useMemo(() => {
    return allJobGroups.map((g) => ({ value: g, label: g }));
  }, [allJobGroups]);

  // ── Job Group Options for Admin Management Filter ─────
  const adminFilterGroupOptions = useMemo(() => {
    return allJobGroups
      .filter((g) => !adminFilterJobGroups.includes(g))
      .map((g) => ({ value: g, label: g }));
  }, [allJobGroups, adminFilterJobGroups]);

  // ── Unique job groups for dashboard filter dropdown ───
  const groupOptions = useMemo(() => {
    const groups = Array.from(new Set(jobPosts.map((j) => j.group).filter(Boolean)));
    return groups.map((g) => ({ value: g, label: g }));
  }, [jobPosts]);

  // ── Filtered job rows ─────────────────────────────────
  const filteredJobs = useMemo(() => {
    return jobPosts.filter((job) => {
      if (filterGroup && job.group !== filterGroup) return false;
      if (filterSearch.trim()) {
        const q = filterSearch.toLowerCase().trim();
        const titleLower = (job.title || "").toLowerCase().trim();
        const matchTitle = titleLower.startsWith(q) || titleLower.split(/\s+/).some((w) => w.startsWith(q));
        if (!matchTitle) return false;
      }
      if (filterStartDate && job.startDate < filterStartDate) return false;
      if (filterEndDate && job.endDate > filterEndDate) return false;
      if (filterStatus === "active" && !job.isActive) return false;
      if (filterStatus === "inactive" && job.isActive) return false;
      return true;
    });
  }, [jobPosts, filterGroup, filterSearch, filterStartDate, filterEndDate, filterStatus]);

  // ── Filtered Admins rows (for Chief Admin) ────────────
  const filteredAdmins = useMemo(() => {
    return adminsList.filter((a) => {
      if (a.role === "chief" || a.username?.toLowerCase() === "chiefadmin") return false;

      // Filter by selected job group badges (if any)
      if (adminFilterJobGroups.length > 0) {
        const hasMatchingGroup =
          a.assignedJobGroups &&
          a.assignedJobGroups.some((g) => adminFilterJobGroups.includes(g));
        if (!hasMatchingGroup) return false;
      }

      if (!adminSearch.trim()) return true;
      const query = adminSearch.toLowerCase().trim();
      const matchUsername =
        (a.username || "").toLowerCase().startsWith(query) ||
        (a.username || "").toLowerCase().split(/\s+/).some((w) => w.startsWith(query));
      const matchName =
        (a.name || "").toLowerCase().startsWith(query) ||
        (a.name || "").toLowerCase().split(/\s+/).some((w) => w.startsWith(query));
      return matchUsername || matchName;
    });
  }, [adminsList, adminSearch, adminFilterJobGroups]);

  const pageSizeNum = Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / pageSizeNum));
  const paginatedJobs = useMemo(() => {
    const start = (page - 1) * pageSizeNum;
    return filteredJobs.slice(start, start + pageSizeNum);
  }, [filteredJobs, page, pageSizeNum]);

  const pageNumbers = useMemo(() => getPaginationRange(page, totalPages), [page, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [filterGroup, filterSearch, filterStartDate, filterEndDate, filterStatus, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const handleGoToPage = () => {
    const target = Number(goToInput);
    if (!Number.isInteger(target) || target < 1 || target > totalPages) return;
    setPage(target);
    setGoToInput("");
  };

  const totalJobs = jobPosts.length;
  const activeJobs = jobPosts.filter((j) => j.isActive).length;

  const handleResetFilters = () => {
    setFilterGroup(null);
    setFilterSearch("");
    setFilterStartDate("");
    setFilterEndDate("");
    setFilterStatus(null);
  };

  const getTodayStr = () => {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  };

  // ── Status toggle ─────────────────────────────────────
  const handleToggleStatus = (job: AdminJobOverviewItem) => {
    if (job.isActive) {
      deactivateJob(job.id);
    } else {
      setTargetJob(job);
      setDateChoice("current");
      const todayStr = getTodayStr();
      const nextMonth = new Date();
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const nextMonthStr = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}-${String(nextMonth.getDate()).padStart(2, "0")}`;
      setNewStartDate(todayStr);
      setNewEndDate(nextMonthStr);
      setReactivateOpened(true);
    }
  };

  const deactivateJob = async (jobId: number) => {
    setJobPosts((prev) => prev.map((jp) => jp.id === jobId ? { ...jp, isActive: false, status: "Inactive" } : jp));
    try {
      await updateJobStatus(jobId, false);
    } catch {
      setJobPosts((prev) => prev.map((jp) => jp.id === jobId ? { ...jp, isActive: true, status: "Active" } : jp));
    }
  };

  const handleConfirmReactivate = async () => {
    if (!targetJob) return;
    setReactivating(true);
    try {
      const result = await updateJobStatus(
        targetJob.id,
        true,
        dateChoice === "new" ? newStartDate : undefined,
        dateChoice === "new" ? newEndDate : undefined
      );
      setJobPosts((prev) =>
        prev.map((jp) =>
          jp.id === targetJob.id
            ? {
                ...jp,
                isActive: true,
                status: "Active",
                startDate: result.startDate || jp.startDate,
                endDate: result.endDate || jp.endDate,
              }
            : jp
        )
      );
      setReactivateOpened(false);
      setTargetJob(null);
    } catch (err) {
      console.error("Failed to reactivate job:", err);
    } finally {
      setReactivating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteJobPost(deleteTarget.id);
      setJobPosts((prev) => prev.filter((jp) => jp.id !== deleteTarget.id));
      setDeleteTarget(null);
      setCvDownloaded(false);
    } catch (err: any) {
      console.error("Failed to delete job:", err);
      alert(err.message || "Failed to delete job post.");
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadCvFolder = () => {
    if (!deleteTarget) return;
    const downloadUrl = `http://localhost:5000/api/applications/job/${deleteTarget.id}/download-zip`;
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.setAttribute("download", `CVs_job_${deleteTarget.id}.zip`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setCvDownloaded(true);
  };

  // ── Modal Handlers for Admin Management ───────────────

  // 0. Filter Job Groups for Manage Admins
  const handleAddAdminFilterGroup = () => {
    if (selectedAdminFilterGroup && !adminFilterJobGroups.includes(selectedAdminFilterGroup)) {
      setAdminFilterJobGroups([...adminFilterJobGroups, selectedAdminFilterGroup]);
      setSelectedAdminFilterGroup(null);
    }
  };

  const handleRemoveAdminFilterGroup = (groupToRemove: string) => {
    setAdminFilterJobGroups(adminFilterJobGroups.filter((g) => g !== groupToRemove));
  };

  const handleClearAllAdminFilterGroups = () => {
    setAdminFilterJobGroups([]);
    setSelectedAdminFilterGroup(null);
  };

  // 1. Create Admin
  const handleOpenCreateAdmin = () => {
    setNewAdminUsername("");
    setNewAdminPassword("");
    setNewAdminSelectedGroup(null);
    setNewAdminGroups([]);
    setCreateAdminError(null);
    setCreateAdminOpened(true);
  };

  const handleAddGroupToNewAdmin = () => {
    if (newAdminSelectedGroup && !newAdminGroups.includes(newAdminSelectedGroup)) {
      setNewAdminGroups([...newAdminGroups, newAdminSelectedGroup]);
      setNewAdminSelectedGroup(null);
    }
  };

  const handleRemoveGroupFromNewAdmin = (groupToRemove: string) => {
    setNewAdminGroups(newAdminGroups.filter((g) => g !== groupToRemove));
  };

  const handleConfirmCreateAdmin = async () => {
    if (!newAdminUsername.trim() || !newAdminPassword.trim()) {
      setCreateAdminError("Username and password are required.");
      return;
    }
    setSavingAdmin(true);
    setCreateAdminError(null);
    try {
      const result = await createAdminUser({
        username: newAdminUsername.trim(),
        password: newAdminPassword.trim(),
        assignedJobGroups: newAdminGroups,
      });
      setAdminsList((prev) => [...prev, result.admin]);
      setCreateAdminOpened(false);
    } catch (err: any) {
      setCreateAdminError(err.message || "Failed to create admin account.");
    } finally {
      setSavingAdmin(false);
    }
  };

  // 2. Create Job Group
  const handleOpenCreateGroup = () => {
    setNewJobGroupName("");
    setCreateGroupError(null);
    setCreateGroupOpened(true);
  };

  const handleConfirmCreateJobGroup = async () => {
    if (!newJobGroupName.trim()) {
      setCreateGroupError("Please enter a job group name.");
      return;
    }
    setSavingGroup(true);
    setCreateGroupError(null);
    try {
      const res = await createJobGroup(newJobGroupName.trim());
      setAllJobGroups(res.groups || [...allJobGroups, newJobGroupName.trim()]);
      setCreateGroupOpened(false);
    } catch (err: any) {
      setCreateGroupError(err.message || "Failed to create job group.");
    } finally {
      setSavingGroup(false);
    }
  };

  // 3. Edit Assigned Job Groups
  const handleOpenAssignedGroups = (targetAdmin: AdminUser) => {
    setSelectedAdminForGroups(targetAdmin);
    setEditingAssignedGroups(targetAdmin.assignedJobGroups || []);
    setSelectedGroupToAdd(null);
    setAssignedGroupsOpened(true);
  };

  const handleAddGroupToAssigned = () => {
    if (selectedGroupToAdd && !editingAssignedGroups.includes(selectedGroupToAdd)) {
      setEditingAssignedGroups([...editingAssignedGroups, selectedGroupToAdd]);
      setSelectedGroupToAdd(null);
    }
  };

  const handleRemoveAssignedGroup = (groupToRemove: string) => {
    setEditingAssignedGroups(editingAssignedGroups.filter((g) => g !== groupToRemove));
  };

  const handleConfirmSaveAssignedGroups = async () => {
    if (!selectedAdminForGroups) return;
    setSavingAssignedGroups(true);
    try {
      await updateAdminJobGroups(selectedAdminForGroups.id, editingAssignedGroups);
      setAdminsList((prev) =>
        prev.map((a) =>
          a.id === selectedAdminForGroups.id
            ? { ...a, assignedJobGroups: editingAssignedGroups }
            : a
        )
      );
      setAssignedGroupsOpened(false);
      setSelectedAdminForGroups(null);
    } catch (err) {
      console.error("Failed to update assigned job groups:", err);
    } finally {
      setSavingAssignedGroups(false);
    }
  };

  // 4. Reset Password
  const handleOpenResetPassword = (targetAdmin: AdminUser) => {
    setSelectedAdminForPassword(targetAdmin);
    setResetPasswordInput("");
    setResetPasswordError(null);
    setResetPasswordOpened(true);
  };

  const handleConfirmResetPassword = async () => {
    if (!selectedAdminForPassword) return;
    if (!resetPasswordInput.trim() || resetPasswordInput.trim().length < 4) {
      setResetPasswordError("Password must be at least 4 characters.");
      return;
    }
    setSavingPassword(true);
    setResetPasswordError(null);
    try {
      await resetAdminPassword(selectedAdminForPassword.id, resetPasswordInput.trim());
      setResetPasswordOpened(false);
      setSelectedAdminForPassword(null);
    } catch (err: any) {
      setResetPasswordError(err.message || "Failed to reset password.");
    } finally {
      setSavingPassword(false);
    }
  };

  // 5. Delete Admin
  const handleOpenDeleteAdmin = (targetAdmin: AdminUser) => {
    if (targetAdmin.assignedJobGroups && targetAdmin.assignedJobGroups.length > 0) return;
    setSelectedAdminForDelete(targetAdmin);
    setDeleteAdminOpened(true);
  };

  const handleConfirmDeleteAdmin = async () => {
    if (!selectedAdminForDelete) return;
    setDeletingAdminUser(true);
    try {
      await deleteAdminUser(selectedAdminForDelete.id);
      setAdminsList((prev) => prev.filter((a) => a.id !== selectedAdminForDelete.id));
      setDeleteAdminOpened(false);
      setSelectedAdminForDelete(null);
    } catch (err) {
      console.error("Failed to delete admin:", err);
    } finally {
      setDeletingAdminUser(false);
    }
  };

  if (!admin) {
    return (
      <Box
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#F8FAFC",
        }}
      >
        <Text size="xl">Loading admin session...</Text>
      </Box>
    );
  }

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminSiteHeader />

      {/* ── Page Body ───────────────────────────────────── */}
      <Container size="xl" py={32}>
        {/* Page title */}
        <Title order={2} fw={700} c="#1E293B" mb={16}>
          {isChiefAdmin ? "Chief Admin Dashboard" : "Admin Dashboard"}
        </Title>

        {/* ── Dashboard Navigation Tabs (Shown for Chief Admin) ── */}
        <Tabs
          value={activeTab}
          onChange={(val) => {
            if (val === "profile") {
              navigate("/admin/company-profile");
            } else if (val) {
              setActiveTab(val);
            }
          }}
          color="green"
          variant="outline"
          mb={24}
        >
          {isChiefAdmin && (
            <Tabs.List style={{ borderColor: "#E2E8F0", gap: 12, marginBottom: 24 }}>
              <Tabs.Tab
                value="jobs"
                style={{
                  fontSize: "0.95rem",
                  fontWeight: activeTab === "jobs" ? 700 : 500,
                  color: activeTab === "jobs" ? "#16A34A" : "#64748B",
                  borderBottom: activeTab === "jobs" ? "3px solid #16A34A" : "3px solid transparent",
                  padding: "8px 16px",
                }}
              >
                Job Post Lists
              </Tabs.Tab>

              <Tabs.Tab
                value="admins"
                style={{
                  fontSize: "0.95rem",
                  fontWeight: activeTab === "admins" ? 700 : 500,
                  color: activeTab === "admins" ? "#16A34A" : "#64748B",
                  borderBottom: activeTab === "admins" ? "3px solid #16A34A" : "3px solid transparent",
                  padding: "8px 16px",
                }}
              >
                Manage Admins
              </Tabs.Tab>

              <Tabs.Tab
                value="profile"
                style={{
                  fontSize: "0.95rem",
                  fontWeight: 500,
                  color: "#64748B",
                  borderBottom: "3px solid transparent",
                  padding: "8px 16px",
                }}
              >
                Company Profile
              </Tabs.Tab>
            </Tabs.List>
          )}

          {/* ─────────────────────────────────────────────────── */}
          {/* TAB 1: JOB POST LISTS                               */}
          {/* ─────────────────────────────────────────────────── */}
          <Tabs.Panel value="jobs">
            <Paper withBorder radius="md" p="lg" bg="#FFFFFF">
            {/* Section header row */}
            <Group justify="space-between" align="flex-end" mb={16}>
              <Box>
                <Text fw={700} size="lg" c="#1E293B">
                  Job Post Management
                </Text>
                <Text size="sm" c="dimmed" mt={2}>
                  {totalJobs} Job Post{totalJobs !== 1 ? "s" : ""} / {activeJobs} Active Job Post{activeJobs !== 1 ? "s" : ""}
                </Text>
              </Box>
              <Button
                variant="filled"
                color="green"
                size="sm"
                radius="md"
                leftSection={<IconPlus size={15} />}
                onClick={() => navigate("/admin/jobs/new")}
              >
                Create Job Post
              </Button>
            </Group>

            {/* ── Filter Bar ─────────────────────────────── */}
            <Group gap={8} mb={12} align="center" wrap="wrap" justify="flex-end">
              <Select
                placeholder="Job Groups"
                data={groupOptions}
                value={filterGroup}
                onChange={setFilterGroup}
                clearable
                size="sm"
                radius="md"
                rightSection={<IconChevronDown size={14} />}
                styles={{ input: { borderColor: "#CBD5E1", minWidth: 140 } }}
              />

              <TextInput
                placeholder="Search Job Posts"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                size="sm"
                radius="md"
                leftSection={<IconSearch size={14} color="#94A3B8" />}
                styles={{ input: { borderColor: "#CBD5E1", minWidth: 180 } }}
              />

              <TextInput
                placeholder="Start Date"
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                size="sm"
                radius="md"
                styles={{ input: { borderColor: "#CBD5E1", minWidth: 140 } }}
              />

              <TextInput
                placeholder="End Date"
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                size="sm"
                radius="md"
                styles={{ input: { borderColor: "#CBD5E1", minWidth: 140 } }}
              />

              <Select
                placeholder="Status"
                data={[
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
                value={filterStatus}
                onChange={setFilterStatus}
                clearable
                size="sm"
                radius="md"
                rightSection={<IconChevronDown size={14} />}
                styles={{ input: { borderColor: "#CBD5E1", minWidth: 120 } }}
              />

              <Tooltip label="Reset Filters" withArrow position="bottom">
                <ActionIcon
                  variant="outline"
                  color="orange"
                  size={36}
                  radius="md"
                  onClick={handleResetFilters}
                  aria-label="Reset Filters"
                >
                  <IconRefresh size={16} />
                </ActionIcon>
              </Tooltip>
            </Group>

            {/* ── Table ──────────────────────────────────── */}
            <Table.ScrollContainer minWidth={800}>
              <Table withTableBorder withColumnBorders style={{ backgroundColor: "#FFFFFF" }}>
                <Table.Thead style={{ backgroundColor: "#16A34A" }}>
                  <Table.Tr>
                    {["#", "Job Groups", "Job Posts", "Start Date", "End Date", "Status", "Applicants", "Action"].map((h) => (
                      <Table.Th
                        key={h}
                        style={{
                          padding: "12px 14px",
                          fontWeight: 700,
                          fontSize: "0.875rem",
                          color: "#FFFFFF",
                          borderBottom: "2px solid #15803D",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {h}
                      </Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>

                <Table.Tbody>
                  {filteredJobs.length > 0 ? (
                    paginatedJobs.map((job, idx) => (
                      <Table.Tr key={job.id}>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151", fontWeight: 500 }}>
                          {(page - 1) * pageSizeNum + idx + 1}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>
                          {job.group || "—"}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151", fontWeight: 500 }}>
                          {job.title}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>
                          {job.startDate}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>
                          {job.endDate}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px" }}>
                          <Group gap={6} wrap="nowrap">
                            <Switch
                              checked={job.isActive}
                              onChange={() => handleToggleStatus(job)}
                              color="green"
                              size="sm"
                              aria-label={`Toggle ${job.title}`}
                            />
                            <Badge color={job.isActive ? "green" : "red"} variant="light" radius="sm" size="sm">
                              {job.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </Group>
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px" }}>
                          <Text
                            size="sm"
                            c="blue.6"
                            fw={500}
                            style={{ cursor: "pointer", textDecoration: "underline" }}
                            onClick={() => navigate(`/admin/jobs/${job.id}/applicants`)}
                          >
                            {job.applicants} Applicant{job.applicants !== 1 ? "s" : ""}
                          </Text>
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px" }}>
                          <Group gap={6} wrap="nowrap">
                            <Button
                              size="compact-sm"
                              variant="outline"
                              color="dark"
                              radius="sm"
                              style={{ borderColor: "#1a1a1a", color: "#1a1a1a" }}
                              onClick={() => navigate(`/admin/jobs/${job.id}/edit`)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="compact-sm"
                              variant="outline"
                              color="dark"
                              radius="sm"
                              disabled={job.isActive}
                              onClick={() => !job.isActive && setDeleteTarget(job)}
                              title={job.isActive ? "Deactivate the job before deleting" : "Delete this job"}
                              style={
                                job.isActive
                                  ? undefined
                                  : { borderColor: "#1a1a1a", color: "#1a1a1a" }
                              }
                            >
                              Delete
                            </Button>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    ))
                  ) : (
                    <Table.Tr>
                      <Table.Td
                        colSpan={8}
                        style={{
                          padding: "20px",
                          textAlign: "center",
                          color: "#94A3B8",
                          fontSize: "0.875rem",
                        }}
                      >
                        No job posts found.
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>

            {/* ── Pagination ─────────────────────────────── */}
            {filteredJobs.length > 0 && (
              <Group justify="center" align="center" gap={32} mt={20} wrap="wrap">
                <Group gap={4} align="center">
                  <ActionIcon
                    variant="outline"
                    color="green"
                    size={36}
                    radius="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    style={{ borderColor: "#16A34A", color: "#16A34A", borderRadius: 4 }}
                  >
                    <IconChevronLeft size={18} />
                  </ActionIcon>

                  {pageNumbers.map((item, i) =>
                    item === "ellipsis" ? (
                      <Text key={`ellipsis-${i}`} size="sm" c="#1E293B" px={4}>
                        ...
                      </Text>
                    ) : (
                      <ActionIcon
                        key={item}
                        variant={page === item ? "filled" : "outline"}
                        color="green"
                        size={36}
                        radius="sm"
                        onClick={() => setPage(item)}
                        aria-label={`Page ${item}`}
                        style={
                          page === item
                            ? { backgroundColor: "#16A34A", color: "#FFFFFF", borderRadius: 4 }
                            : { color: "#1E293B", fontWeight: 600, borderColor: "#CBD5E1", borderRadius: 4 }
                        }
                      >
                        {item}
                      </ActionIcon>
                    )
                  )}

                  <ActionIcon
                    variant="outline"
                    color="green"
                    size={36}
                    radius="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    style={{ borderColor: "#16A34A", color: "#16A34A", borderRadius: 4 }}
                  >
                    <IconChevronRight size={18} />
                  </ActionIcon>
                </Group>

                <Group gap={8} align="center">
                  <Text size="sm" c="#1E293B" fw={500}>
                    Page Items :
                  </Text>
                  <Select
                    data={PAGE_SIZE_OPTIONS}
                    value={pageSize}
                    onChange={(val) => val && setPageSize(val)}
                    size="sm"
                    radius="sm"
                    w={72}
                    rightSection={<IconChevronDown size={14} />}
                    styles={{
                      input: {
                        borderColor: "#CBD5E1",
                        backgroundColor: "#FFFFFF",
                        color: "#1E293B",
                        fontWeight: 600,
                        borderRadius: 4,
                      },
                    }}
                  />
                </Group>

                <Group gap={8} align="center">
                  <Text size="sm" c="#1E293B" fw={500}>
                    Go to :
                  </Text>
                  <TextInput
                    placeholder="e.g. 16"
                    value={goToInput}
                    onChange={(e) => setGoToInput(e.target.value.replace(/\D/g, ""))}
                    onKeyDown={(e) => e.key === "Enter" && handleGoToPage()}
                    size="sm"
                    radius="sm"
                    w={90}
                    styles={{
                      input: {
                        borderColor: "#CBD5E1",
                        backgroundColor: "#FFFFFF",
                        color: "#1E293B",
                        borderRadius: 4,
                      },
                    }}
                  />
                  <Button
                    size="sm"
                    radius="sm"
                    color="green"
                    variant="filled"
                    onClick={handleGoToPage}
                    disabled={!goToInput || Number(goToInput) < 1 || Number(goToInput) > totalPages}
                    style={{ borderRadius: 4 }}
                  >
                    Go
                  </Button>
                </Group>
              </Group>
            )}
            </Paper>
          </Tabs.Panel>

          {/* ─────────────────────────────────────────────────── */}
          {/* TAB 2: MANAGE ADMINS (JOB GROUPS MANAGEMENT)        */}
          {/* ─────────────────────────────────────────────────── */}
          {isChiefAdmin && (
            <Tabs.Panel value="admins">
              <Paper withBorder radius="md" p="lg" bg="#FFFFFF">
            {/* Top row: Title + Buttons */}
            <Group justify="space-between" align="flex-start" mb={20} wrap="wrap">
              <Box>
                <Text fw={700} size="xl" c="#1E293B">
                  Job Groups Management
                </Text>
                <Text size="sm" c="dimmed" mt={4}>
                  {totalJobs} Job Posts / {filteredAdmins.length} Admins
                </Text>
              </Box>

              <Group gap={12}>
                <Button
                  variant="outline"
                  color="dark"
                  size="sm"
                  radius="md"
                  onClick={handleOpenCreateAdmin}
                  style={{ borderColor: "#000000", color: "#000000", fontWeight: 600 }}
                >
                  Create New Admin
                </Button>
                <Button
                  variant="outline"
                  color="dark"
                  size="sm"
                  radius="md"
                  onClick={handleOpenCreateGroup}
                  style={{ borderColor: "#000000", color: "#000000", fontWeight: 600 }}
                >
                  Create New Job Group
                </Button>
              </Group>
            </Group>

            {/* Search and Job Group Filter Row */}
            <Group justify="flex-end" align="center" mb={adminFilterJobGroups.length > 0 ? 10 : 16} gap={10} wrap="wrap">
              <Select
                placeholder="Select Job Group"
                data={adminFilterGroupOptions}
                value={selectedAdminFilterGroup}
                onChange={setSelectedAdminFilterGroup}
                clearable
                searchable
                size="sm"
                radius="md"
                styles={{ input: { borderColor: "#CBD5E1", width: 200 } }}
              />
              <Button
                variant="outline"
                color="dark"
                size="sm"
                radius="md"
                disabled={!selectedAdminFilterGroup}
                onClick={handleAddAdminFilterGroup}
                style={{ borderColor: "#000000", color: "#000000", fontWeight: 600 }}
              >
                Add
              </Button>
              <TextInput
                placeholder="Search Admins"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                size="sm"
                radius="md"
                leftSection={<IconSearch size={16} color="#94A3B8" />}
                styles={{ input: { borderColor: "#CBD5E1", width: 220 } }}
              />
            </Group>

            {/* Active Job Group Filter Badges */}
            {adminFilterJobGroups.length > 0 && (
              <Group justify="flex-end" align="center" gap={8} mb={16} wrap="wrap">
                <Text size="xs" fw={600} c="dimmed">
                  Filtering by:
                </Text>
                {adminFilterJobGroups.map((grp) => (
                  <Badge
                    key={grp}
                    variant="filled"
                    color="gray"
                    radius="md"
                    size="md"
                    style={{
                      backgroundColor: "#E2E8F0",
                      color: "#334155",
                      textTransform: "none",
                      paddingRight: 6,
                    }}
                    rightSection={
                      <ActionIcon
                        size={14}
                        color="gray"
                        variant="transparent"
                        onClick={() => handleRemoveAdminFilterGroup(grp)}
                        aria-label={`Remove ${grp} filter`}
                      >
                        <IconX size={12} color="#475569" />
                      </ActionIcon>
                    }
                  >
                    {grp}
                  </Badge>
                ))}
                <Button
                  variant="subtle"
                  color="red"
                  size="xs"
                  onClick={handleClearAllAdminFilterGroups}
                  style={{ fontWeight: 600, paddingLeft: 6, paddingRight: 6 }}
                >
                  Clear all
                </Button>
              </Group>
            )}

            {/* Admins Table */}
            <Table.ScrollContainer minWidth={700}>
              <Table withTableBorder withColumnBorders style={{ backgroundColor: "#FFFFFF" }}>
                <Table.Thead style={{ backgroundColor: "#D1D5DB" }}>
                  <Table.Tr>
                    <Table.Th
                      style={{
                        padding: "12px 14px",
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: "#1E293B",
                        width: 60,
                        textAlign: "center",
                      }}
                    >
                      #
                    </Table.Th>
                    <Table.Th
                      style={{
                        padding: "12px 14px",
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: "#1E293B",
                        width: 160,
                      }}
                    >
                      Admins
                    </Table.Th>
                    <Table.Th
                      style={{
                        padding: "12px 14px",
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: "#1E293B",
                      }}
                    >
                      Assigned Job Groups
                    </Table.Th>
                    <Table.Th
                      style={{
                        padding: "12px 14px",
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: "#1E293B",
                        width: 150,
                        textAlign: "center",
                      }}
                    >
                      Action
                    </Table.Th>
                  </Table.Tr>
                </Table.Thead>

                <Table.Tbody>
                  {filteredAdmins.length > 0 ? (
                    filteredAdmins.map((ad, idx) => (
                      <Table.Tr key={ad.id}>
                        <Table.Td style={{ padding: "12px 14px", textAlign: "center", fontWeight: 500, color: "#374151" }}>
                          {idx + 1}
                        </Table.Td>
                        <Table.Td style={{ padding: "12px 14px", fontWeight: 600, color: "#1E293B" }}>
                          {ad.username}
                        </Table.Td>
                        <Table.Td style={{ padding: "12px 14px" }}>
                          <Group gap={8} wrap="wrap">
                            {ad.assignedJobGroups && ad.assignedJobGroups.length > 0 ? (
                              ad.assignedJobGroups.map((grp) => (
                                <Badge
                                  key={grp}
                                  variant="filled"
                                  color="gray"
                                  radius="md"
                                  size="md"
                                  style={{
                                    backgroundColor: "#E2E8F0",
                                    color: "#334155",
                                    fontWeight: 500,
                                    textTransform: "none",
                                    padding: "6px 10px",
                                  }}
                                >
                                  {grp}
                                </Badge>
                              ))
                            ) : (
                              <Text size="sm" c="dimmed">
                                No job groups assigned
                              </Text>
                            )}
                          </Group>
                        </Table.Td>
                        <Table.Td style={{ padding: "12px 14px", textAlign: "center" }}>
                          <Group gap={10} justify="center" wrap="nowrap">
                            {/* 1. Assign Job Groups */}
                            <Tooltip label="Assign Job Groups" withArrow position="top">
                              <ActionIcon
                                variant="subtle"
                                color="dark"
                                size={32}
                                radius="md"
                                onClick={() => handleOpenAssignedGroups(ad)}
                                aria-label="Assign Job Groups"
                                style={{ backgroundColor: "#E2E8F0" }}
                              >
                                <IconSitemap size={18} color="#1E293B" />
                              </ActionIcon>
                            </Tooltip>

                            {/* 2. Reset Password */}
                            <Tooltip label="Reset Password" withArrow position="top">
                              <ActionIcon
                                variant="subtle"
                                color="dark"
                                size={32}
                                radius="md"
                                onClick={() => handleOpenResetPassword(ad)}
                                aria-label="Reset Password"
                                style={{ backgroundColor: "#E2E8F0" }}
                              >
                                <IconKey size={18} color="#1E293B" />
                              </ActionIcon>
                            </Tooltip>

                            {/* 3. Delete Admin */}
                            {ad.assignedJobGroups && ad.assignedJobGroups.length > 0 ? (
                              <Tooltip label="Cannot delete admin with assigned job groups" withArrow position="top">
                                <Box component="span" style={{ display: "inline-flex" }}>
                                  <ActionIcon
                                    variant="subtle"
                                    color="gray"
                                    size={32}
                                    radius="md"
                                    disabled
                                    aria-label="Delete Admin"
                                    style={{
                                      backgroundColor: "#F1F5F9",
                                      color: "#94A3B8",
                                      cursor: "not-allowed",
                                      opacity: 0.6,
                                    }}
                                  >
                                    <IconTrash size={18} />
                                  </ActionIcon>
                                </Box>
                              </Tooltip>
                            ) : (
                              <Tooltip label="Delete Admin" withArrow position="top">
                                <ActionIcon
                                  variant="subtle"
                                  color="dark"
                                  size={32}
                                  radius="md"
                                  onClick={() => handleOpenDeleteAdmin(ad)}
                                  aria-label="Delete Admin"
                                  style={{ backgroundColor: "#E2E8F0" }}
                                >
                                  <IconTrash size={18} color="#1E293B" />
                                </ActionIcon>
                              </Tooltip>
                            )}
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    ))
                  ) : (
                    <Table.Tr>
                      <Table.Td
                        colSpan={4}
                        style={{
                          padding: "24px",
                          textAlign: "center",
                          color: "#94A3B8",
                          fontSize: "0.875rem",
                        }}
                      >
                        No admin accounts found.
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </Paper>
        </Tabs.Panel>
          )}
        </Tabs>
      </Container>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 1: CREATE ADMIN (create-admin-acc)             */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={createAdminOpened}
        onClose={() => setCreateAdminOpened(false)}
        title={<Text fw={700} size="md">Create Admin</Text>}
        centered
        radius="md"
        size="md"
      >
        <Stack gap="md">
          {createAdminError && (
            <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md">
              {createAdminError}
            </Alert>
          )}

          <TextInput
            label="Username :"
            placeholder="Enter username"
            value={newAdminUsername}
            onChange={(e) => setNewAdminUsername(e.target.value)}
            required
            styles={{ label: { fontWeight: 600, color: "#1E293B" } }}
          />

          <PasswordInput
            label="Password :"
            placeholder="Enter password"
            value={newAdminPassword}
            onChange={(e) => setNewAdminPassword(e.target.value)}
            required
            styles={{ label: { fontWeight: 600, color: "#1E293B" } }}
          />

          <Box>
            <Text fw={600} size="sm" c="#1E293B" mb={4}>
              Job Groups :
            </Text>
            <Group gap={8} align="center">
              <Select
                placeholder="Choose Job Group"
                data={availableJobGroupOptions}
                value={newAdminSelectedGroup}
                onChange={setNewAdminSelectedGroup}
                style={{ flex: 1 }}
                rightSection={<IconChevronDown size={14} />}
              />
              <Button
                variant="outline"
                color="dark"
                radius="sm"
                onClick={handleAddGroupToNewAdmin}
                disabled={!newAdminSelectedGroup}
                style={{ borderColor: "#000000", color: "#000000" }}
              >
                Add
              </Button>
            </Group>
          </Box>

          {/* Added job groups chips */}
          <Paper p="sm" radius="md" withBorder bg="#F8FAFC" style={{ minHeight: 48 }}>
            {newAdminGroups.length > 0 ? (
              <Group gap={8} wrap="wrap">
                {newAdminGroups.map((grp) => (
                  <Badge
                    key={grp}
                    variant="filled"
                    color="gray"
                    radius="md"
                    size="md"
                    style={{
                      backgroundColor: "#E2E8F0",
                      color: "#334155",
                      textTransform: "none",
                    }}
                    rightSection={
                      <ActionIcon
                        size={14}
                        color="gray"
                        variant="transparent"
                        onClick={() => handleRemoveGroupFromNewAdmin(grp)}
                      >
                        <IconX size={12} color="#475569" />
                      </ActionIcon>
                    }
                  >
                    {grp}
                  </Badge>
                ))}
              </Group>
            ) : (
              <Text size="xs" c="dimmed">
                No job groups added yet.
              </Text>
            )}
          </Paper>

          <Group justify="center" mt="md" gap={16}>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              loading={savingAdmin}
              onClick={handleConfirmCreateAdmin}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Confirm
            </Button>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              onClick={() => setCreateAdminOpened(false)}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Cancel
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 2: CREATE JOB GROUP (create-job-group)        */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={createGroupOpened}
        onClose={() => setCreateGroupOpened(false)}
        title={<Text fw={700} size="md">Create Job Group</Text>}
        centered
        radius="md"
        size="md"
      >
        <Stack gap="md">
          {createGroupError && (
            <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md">
              {createGroupError}
            </Alert>
          )}

          <TextInput
            label="New Job Group :"
            placeholder="Enter job group name (e.g. Mobile Developer)"
            value={newJobGroupName}
            onChange={(e) => setNewJobGroupName(e.target.value)}
            required
            styles={{ label: { fontWeight: 600, color: "#1E293B" } }}
          />

          <Group justify="center" mt="md" gap={16}>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              loading={savingGroup}
              onClick={handleConfirmCreateJobGroup}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Confirm
            </Button>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              onClick={() => setCreateGroupOpened(false)}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Cancel
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 3: ASSIGNED JOB GROUPS (assigned-job-groups)  */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={assignedGroupsOpened}
        onClose={() => setAssignedGroupsOpened(false)}
        title={
          <Text fw={700} size="md">
            {selectedAdminForGroups?.username || "Admin"} Assigned Job Groups
          </Text>
        }
        centered
        radius="md"
        size="md"
      >
        <Stack gap="md">
          <Box>
            <Text fw={600} size="sm" c="#1E293B" mb={4}>
              Job Groups :
            </Text>
            <Group gap={8} align="center">
              <Select
                placeholder="Choose Job Group"
                data={availableJobGroupOptions}
                value={selectedGroupToAdd}
                onChange={setSelectedGroupToAdd}
                style={{ flex: 1 }}
                rightSection={<IconChevronDown size={14} />}
              />
              <Button
                variant="outline"
                color="dark"
                radius="sm"
                onClick={handleAddGroupToAssigned}
                disabled={!selectedGroupToAdd}
                style={{ borderColor: "#000000", color: "#000000" }}
              >
                Add
              </Button>
            </Group>
          </Box>

          {/* Assigned chips */}
          <Paper p="sm" radius="md" withBorder bg="#F8FAFC" style={{ minHeight: 48 }}>
            {editingAssignedGroups.length > 0 ? (
              <Group gap={8} wrap="wrap">
                {editingAssignedGroups.map((grp) => (
                  <Badge
                    key={grp}
                    variant="filled"
                    color="gray"
                    radius="md"
                    size="md"
                    style={{
                      backgroundColor: "#E2E8F0",
                      color: "#334155",
                      textTransform: "none",
                    }}
                    rightSection={
                      <ActionIcon
                        size={14}
                        color="gray"
                        variant="transparent"
                        onClick={() => handleRemoveAssignedGroup(grp)}
                      >
                        <IconX size={12} color="#475569" />
                      </ActionIcon>
                    }
                  >
                    {grp}
                  </Badge>
                ))}
              </Group>
            ) : (
              <Text size="xs" c="dimmed">
                No job groups assigned.
              </Text>
            )}
          </Paper>

          <Group justify="center" mt="md" gap={16}>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              loading={savingAssignedGroups}
              onClick={handleConfirmSaveAssignedGroups}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Confirm
            </Button>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              onClick={() => setAssignedGroupsOpened(false)}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Cancel
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 4: RESET PASSWORD (reset-password)            */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={resetPasswordOpened}
        onClose={() => setResetPasswordOpened(false)}
        title={<Text fw={700} size="md">Reset Password</Text>}
        centered
        radius="md"
        size="sm"
      >
        <Stack gap="md">
          {resetPasswordError && (
            <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md">
              {resetPasswordError}
            </Alert>
          )}

          <PasswordInput
            label="New Password :"
            placeholder="Enter new password"
            value={resetPasswordInput}
            onChange={(e) => setResetPasswordInput(e.target.value)}
            required
            styles={{ label: { fontWeight: 600, color: "#1E293B" } }}
          />

          <Group justify="center" mt="md" gap={16}>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              loading={savingPassword}
              onClick={handleConfirmResetPassword}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Confirm
            </Button>
            <Button
              variant="outline"
              color="dark"
              radius="sm"
              w={100}
              onClick={() => setResetPasswordOpened(false)}
              style={{ borderColor: "#000000", color: "#000000" }}
            >
              Cancel
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 5: DELETE ADMIN ACCOUNT (delete-admin)        */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={deleteAdminOpened}
        onClose={() => setDeleteAdminOpened(false)}
        title={<Text fw={700} size="md">Delete</Text>}
        centered
        radius="md"
        size="sm"
      >
        {selectedAdminForDelete && (
          <Stack gap="md" align="center">
            <IconAlertTriangle size={52} color="#000000" strokeWidth={1.5} />
            <Box ta="center">
              <Text fw={700} size="lg" c="#1E293B">
                Delete Admin Account
              </Text>
              <Text size="md" c="dimmed" mt={4}>
                {selectedAdminForDelete.username}
              </Text>
            </Box>

            <Group justify="center" mt="md" gap={16} w="100%">
              <Button
                variant="outline"
                color="dark"
                radius="sm"
                w={100}
                loading={deletingAdminUser}
                onClick={handleConfirmDeleteAdmin}
                style={{ borderColor: "#000000", color: "#000000" }}
              >
                Confirm
              </Button>
              <Button
                variant="outline"
                color="dark"
                radius="sm"
                w={100}
                onClick={() => setDeleteAdminOpened(false)}
                style={{ borderColor: "#000000", color: "#000000" }}
              >
                Cancel
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* DELETE JOB POST CONFIRMATION MODAL                  */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={!!deleteTarget}
        onClose={() => {
          setDeleteTarget(null);
          setCvDownloaded(false);
        }}
        title={<Text fw={700} size="md">Delete Job Post</Text>}
        centered
        radius="md"
        size="md"
      >
        {deleteTarget && (
          <Stack gap="md">
            <Alert icon={<IconAlertCircle size={20} />} color="red" radius="md">
              Are you sure you want to delete <strong>{deleteTarget.title}</strong>?
              <Text size="sm" mt={6}>
                If you delete this job post, all related applicant data (<strong>{deleteTarget.applicants} applicant{deleteTarget.applicants !== 1 ? "s" : ""}</strong>) and CVs will be permanently removed.
              </Text>
            </Alert>

            {cvDownloaded && (
              <Alert icon={<IconCheck size={18} />} color="green" radius="md">
                CV folder downloaded successfully! You can now choose to delete the job post or cancel.
              </Alert>
            )}

            <Group justify="space-between" mt="sm" wrap="wrap">
              <Button
                variant="outline"
                color="blue"
                leftSection={<IconFileZip size={16} />}
                disabled={deleteTarget.applicants === 0}
                onClick={handleDownloadCvFolder}
                title={deleteTarget.applicants === 0 ? "No applicants to download" : "Download all applicant CVs before deleting"}
              >
                Download CV Folder
              </Button>

              <Group gap="xs">
                <Button
                  variant="default"
                  onClick={() => {
                    setDeleteTarget(null);
                    setCvDownloaded(false);
                  }}
                >
                  Cancel
                </Button>
                <Button color="red" loading={deleting} onClick={handleConfirmDelete}>
                  Delete
                </Button>
              </Group>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* REACTIVATE JOB POST MODAL                           */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={reactivateOpened}
        onClose={() => {
          setReactivateOpened(false);
          setTargetJob(null);
        }}
        title="Reactivate Job Posting"
        centered
        radius="md"
        size="md"
      >
        {targetJob && (
          <Stack gap="md">
            <Box>
              <Text fw={700} size="md" c="#16A34A" mb={4}>
                {targetJob.title}
              </Text>
              <Text size="sm" c="dimmed">
                This job is currently <strong>Inactive / Expired</strong>. Select how you want to update its posting dates:
              </Text>
            </Box>

            <Paper p="xs" withBorder bg="#F8FAFC" radius="sm">
              <Group justify="space-between">
                <Text size="xs" fw={600} c="dimmed">
                  Current Start: <strong>{targetJob.startDate}</strong>
                </Text>
                <Text size="xs" fw={600} c="dimmed">
                  Current End: <strong>{targetJob.endDate}</strong>
                </Text>
              </Group>
            </Paper>

            <Radio.Group
              value={dateChoice}
              onChange={(val) => setDateChoice(val as "current" | "new")}
              name="dateChoice"
              label="Select Action"
            >
              <Stack gap="xs" mt="xs">
                <Radio value="current" label="Keep current dates" />
                <Radio value="new" label="Set new start and end dates" />
              </Stack>
            </Radio.Group>

            {dateChoice === "new" && (
              <Group grow mt="xs">
                <TextInput
                  type="date"
                  label="New Start Date"
                  value={newStartDate}
                  min={getTodayStr()}
                  onChange={(e) => setNewStartDate(e.target.value)}
                  required
                />
                <TextInput
                  type="date"
                  label="New End Date"
                  value={newEndDate}
                  min={newStartDate || getTodayStr()}
                  onChange={(e) => setNewEndDate(e.target.value)}
                  required
                />
              </Group>
            )}

            <Group justify="flex-end" mt="lg">
              <Button
                variant="default"
                onClick={() => {
                  setReactivateOpened(false);
                  setTargetJob(null);
                }}
              >
                Cancel
              </Button>
              <Button color="green" loading={reactivating} onClick={handleConfirmReactivate}>
                Confirm Reactivate
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Box>
  );
}
