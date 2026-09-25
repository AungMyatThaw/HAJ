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
  Alert,
  Stack,
  Table,
  Badge,
  Paper,
  Select,
  ActionIcon,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconAlertCircle,
  IconRefresh,
  IconSearch,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconFileZip,
  IconCheck,
  IconCalendar,
  IconCategory,
  IconBriefcase,
} from "@tabler/icons-react";
import { getJobOverview, updateJobStatus, deleteJobPost, type AdminJobOverviewItem } from "../services/jobService";
import { getCurrentAdmin } from "../utils/auth";
import { isChiefAdminUser } from "../utils/adminCheck";
import { getCompanyById, isCompanyProfileComplete } from "../services/companyService";
import AdminSiteHeader from "../components/AdminSiteHeader";
import AdminTabs from "../components/AdminTabs";
import DateFilterInput from "../components/DateFilterInput";
import SkillCategoryManager from "../components/SkillCategoryManager";
import type { AdminUser } from "../services/authService";
import { getJobGroups } from "../services/authService";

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

const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function JobPostManagementPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [viewMode, setViewMode] = useState<"jobs" | "skills">("jobs");

  // ── Job Posts State ───────────────────────────────────
  const [jobPosts, setJobPosts] = useState<AdminJobOverviewItem[]>([]);
  const [availableJobGroups, setAvailableJobGroups] = useState<string[]>([]);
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

  // ── End Date edit modal (Job) ──────────────────────────
  const [endDateModalJob, setEndDateModalJob] = useState<AdminJobOverviewItem | null>(null);
  const [selectedEndDate, setSelectedEndDate] = useState("");
  const [savingEndDate, setSavingEndDate] = useState(false);
  const [endDateError, setEndDateError] = useState<string | null>(null);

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

    const assigned = isChief ? undefined : currentAdminUser.assignedJobGroups;

    getJobOverview(currentAdminUser.companyId || undefined, assigned)
      .then((data) => {
        setJobPosts(data);
      })
      .catch((err) => {
        console.error("Failed to load job overview:", err);
      });

    if (currentAdminUser.companyId) {
      getJobGroups(currentAdminUser.companyId)
        .then((groups) => {
          if (!isChief && assigned && assigned.length > 0) {
            setAvailableJobGroups(groups.filter((g) => assigned.includes(g)));
          } else {
            setAvailableJobGroups(groups);
          }
        })
        .catch((err) => {
          console.error("Failed to load job groups:", err);
        });
    }
  };

  useEffect(() => {
    const currentAdmin = getCurrentAdmin();
    if (!currentAdmin) {
      navigate("/login");
      return;
    }

    if (isChiefAdminUser(currentAdmin)) {
      const companyId = currentAdmin.companyId;
      if (!companyId || companyId <= 0) {
        navigate("/admin/company/new");
        return;
      }
      getCompanyById(companyId)
        .then((comp) => {
          if (!isCompanyProfileComplete(comp)) {
            navigate("/admin/company/new");
          } else {
            setAdmin(currentAdmin);
            fetchJobData(currentAdmin);
          }
        })
        .catch(() => {
          navigate("/admin/company/new");
        });
      return;
    }

    setAdmin(currentAdmin);
    fetchJobData(currentAdmin);
  }, [navigate]);

  // ── Unique job groups for dashboard filter dropdown ───
  const groupOptions = useMemo(() => {
    const postGroups = jobPosts.map((j) => j.group).filter(Boolean);
    const combined = Array.from(new Set([...availableJobGroups, ...postGroups]));
    return combined.sort().map((g) => ({ value: g, label: g }));
  }, [availableJobGroups, jobPosts]);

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

  // ── End Date Click & Edit Modal Handlers ───────────────
  const handleOpenEndDateModal = (job: AdminJobOverviewItem) => {
    if (!job.isActive) return;
    setEndDateModalJob(job);
    setSelectedEndDate(job.endDate || "");
    const today = getTodayStr();
    if (job.endDate && job.startDate && job.endDate < job.startDate) {
      setEndDateError(`End date cannot be earlier than start date (${job.startDate.replace(/-/g, "/")}).`);
    } else if (job.endDate && job.endDate < today) {
      setEndDateError("End date cannot be earlier than today.");
    } else {
      setEndDateError(null);
    }
  };

  const handleSaveEndDate = async () => {
    if (!endDateModalJob || !selectedEndDate) return;
    const today = getTodayStr();
    if (endDateModalJob.startDate && selectedEndDate < endDateModalJob.startDate) {
      setEndDateError(`End date cannot be earlier than start date (${endDateModalJob.startDate.replace(/-/g, "/")}).`);
      return;
    }
    if (selectedEndDate < today) {
      setEndDateError("End date cannot be earlier than today.");
      return;
    }
    setSavingEndDate(true);
    try {
      const result = await updateJobStatus(
        endDateModalJob.id,
        endDateModalJob.isActive,
        undefined,
        selectedEndDate
      );
      setJobPosts((prev) =>
        prev.map((jp) =>
          jp.id === endDateModalJob.id
            ? { ...jp, endDate: result.endDate || selectedEndDate }
            : jp
        )
      );
      setEndDateModalJob(null);
      setSelectedEndDate("");
      setEndDateError(null);
    } catch (err: any) {
      console.error("Failed to update end date:", err);
      setEndDateError(err.message || "Failed to update end date.");
    } finally {
      setSavingEndDate(false);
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

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminSiteHeader />

      <Container size="xl" py={32}>
        <Title order={2} fw={700} c="#1E293B" mb={16}>
          {isChiefAdmin ? "Chief Admin Dashboard" : "Admin Dashboard"}
        </Title>

        {isChiefAdmin && <AdminTabs />}

        <Paper withBorder radius="md" p="lg" bg="#FFFFFF">
          {/* Section header row */}
          <Group justify="space-between" align="flex-end" mb={16}>
            <Box>
              <Text fw={700} size="lg" c="#1E293B">
                {viewMode === "jobs" ? "Job Post Management" : "Skills Management"}
              </Text>
              <Text size="sm" c="dimmed" mt={2}>
                {viewMode === "jobs"
                  ? `${totalJobs} Job Post${totalJobs !== 1 ? "s" : ""} / ${activeJobs} Active Job Post${activeJobs !== 1 ? "s" : ""}`
                  : "Manage skill categories and their corresponding skills"}
              </Text>
            </Box>
            <Group gap={10}>
              <Button
                variant={viewMode === "skills" ? "outline" : "filled"}
                size="sm"
                radius="md"
                leftSection={viewMode === "skills" ? <IconBriefcase size={15} /> : <IconCategory size={15} />}
                onClick={() => setViewMode(viewMode === "jobs" ? "skills" : "jobs")}
                style={
                  viewMode === "skills"
                    ? { borderColor: "#4F46E5", color: "#4F46E5" }
                    : { backgroundColor: "#4F46E5", color: "#FFFFFF" }
                }
                styles={
                  viewMode === "skills"
                    ? {
                        root: {
                          "&:hover": {
                            backgroundColor: "#DBEAFE",
                            borderColor: "#3B82F6",
                            color: "#1D4ED8",
                          },
                        },
                      }
                    : {}
                }
              >
                {viewMode === "skills" ? "View Job Posts" : "View Skills"}
              </Button>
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
          </Group>

          {viewMode === "skills" ? (
            <SkillCategoryManager companyId={admin?.companyId} />
          ) : (
            <>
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

            <DateFilterInput
              placeholder="Start Date"
              value={filterStartDate}
              onChange={setFilterStartDate}
              minWidth={130}
            />

            <DateFilterInput
              placeholder="End Date"
              value={filterEndDate}
              onChange={setFilterEndDate}
              minWidth={130}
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
                  {["#", "Job Groups", "Job Posts", "Start Date", "End Date", "Application Management", "Applicants", "Action"].map((h) => (
                    <Table.Th
                      key={h}
                      style={{
                        padding: "12px 14px",
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        color: "#FFFFFF",
                        borderRight: "1px solid rgba(255,255,255,0.2)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {h}
                    </Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>

              <Table.Tbody>
                {paginatedJobs.length > 0 ? (
                  paginatedJobs.map((job, idx) => (
                    <Table.Tr
                      key={job.id}
                      style={{
                        backgroundColor: idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
                      }}
                    >
                      <Table.Td style={{ padding: "11px 14px", fontWeight: 600, color: "#1E293B" }}>
                        {(page - 1) * pageSizeNum + idx + 1}
                      </Table.Td>
                      <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>
                        {job.group || "—"}
                      </Table.Td>
                      <Table.Td style={{ padding: "11px 14px", fontWeight: 600, color: "#1E293B" }}>
                        {job.title}
                      </Table.Td>
                      <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>
                        {job.startDate ? job.startDate.replace(/-/g, "/") : "—"}
                      </Table.Td>
                      <Table.Td style={{ padding: "11px 14px" }}>
                        {job.isActive ? (
                          <UnstyledButton
                            onClick={() => handleOpenEndDateModal(job)}
                            style={{
                              cursor: "pointer",
                              color: "#16A34A",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                            title="Click to edit end date"
                          >
                            <Text component="span" size="sm" fw={600} style={{ textDecoration: "underline" }}>
                              {job.endDate ? job.endDate.replace(/-/g, "/") : "—"}
                            </Text>
                            <IconCalendar size={14} color="#16A34A" />
                          </UnstyledButton>
                        ) : (
                          <Text
                            size="sm"
                            c="dimmed"
                            style={{ cursor: "not-allowed", display: "inline-flex", alignItems: "center" }}
                            title="Cannot edit end date of inactive job post"
                          >
                            {job.endDate ? job.endDate.replace(/-/g, "/") : "—"}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td style={{ padding: "11px 14px" }}>
                        <Badge
                          variant="light"
                          color={job.isActive ? "green" : "gray"}
                          radius="sm"
                          size="sm"
                        >
                          {job.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </Table.Td>
                      <Table.Td style={{ padding: "11px 14px" }}>
                        <Text
                          size="sm"
                          c={job.applicants === 0 ? "dimmed" : "#16A34A"}
                          fw={500}
                          style={{
                            cursor: job.applicants === 0 ? "default" : "pointer",
                            textDecoration: job.applicants === 0 ? "none" : "underline",
                            opacity: job.applicants === 0 ? 0.5 : 1,
                          }}
                          onClick={job.applicants === 0 ? undefined : () => navigate(`/admin/jobs/${job.id}/applicants`)}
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
                  placeholder="e.g. 1"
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
            </>
          )}
        </Paper>
      </Container>

      {/* ─────────────────────────────────────────────────── */}
      {/* EDIT END DATE MODAL                                 */}
      {/* ─────────────────────────────────────────────────── */}
      <Modal
        opened={!!endDateModalJob}
        onClose={() => {
          setEndDateModalJob(null);
          setSelectedEndDate("");
          setEndDateError(null);
        }}
        title={<Text fw={700} size="md">Update Job End Date</Text>}
        centered
        radius="md"
        size="md"
      >
        {endDateModalJob && (
          <Stack gap="md">
            <Box>
              <Text fw={700} size="md" c="#16A34A" mb={4}>
                {endDateModalJob.title}
              </Text>
              <Text size="sm" c="dimmed">
                Set a new end date for this active job posting.
              </Text>
            </Box>

            <Paper p="sm" withBorder bg="#F8FAFC" radius="sm">
              <Group justify="space-between">
                <Text size="xs" fw={600} c="dimmed">
                  Start Date: <strong style={{ color: "#1E293B" }}>{endDateModalJob.startDate ? endDateModalJob.startDate.replace(/-/g, "/") : "N/A"}</strong>
                </Text>
                <Text size="xs" fw={600} c="dimmed">
                  Current End Date: <strong style={{ color: "#1E293B" }}>{endDateModalJob.endDate ? endDateModalJob.endDate.replace(/-/g, "/") : "N/A"}</strong>
                </Text>
              </Group>
            </Paper>

            <Box>
              <Text size="sm" fw={600} c="#1E293B" mb={4}>
                Choose New End Date:
              </Text>
              <DateFilterInput
                placeholder="Choose End Date (YY/MM/DD)"
                value={selectedEndDate}
                min={
                  endDateModalJob.startDate && endDateModalJob.startDate > getTodayStr()
                    ? endDateModalJob.startDate
                    : getTodayStr()
                }
                onChange={(val) => {
                  setSelectedEndDate(val);
                  const today = getTodayStr();
                  if (endDateModalJob.startDate && val && val < endDateModalJob.startDate) {
                    setEndDateError(`End date cannot be earlier than start date (${endDateModalJob.startDate.replace(/-/g, "/")}).`);
                  } else if (val && val < today) {
                    setEndDateError("End date cannot be earlier than today.");
                  } else {
                    setEndDateError(null);
                  }
                }}
                minWidth="100%"
              />
            </Box>

            {endDateError && (
              <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md">
                {endDateError}
              </Alert>
            )}

            <Group justify="flex-end" mt="md">
              <Button
                variant="default"
                onClick={() => {
                  setEndDateModalJob(null);
                  setSelectedEndDate("");
                  setEndDateError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                color="green"
                loading={savingEndDate}
                disabled={
                  !selectedEndDate ||
                  selectedEndDate < getTodayStr() ||
                  (!!endDateModalJob.startDate && selectedEndDate < endDateModalJob.startDate)
                }
                onClick={handleSaveEndDate}
              >
                Save End Date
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
    </Box>
  );
}
