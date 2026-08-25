import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Container,
  Paper,
  Title,
  Text,
  Button,
  Group,
  Box,
  Divider,
  Image,
  Avatar,
  Modal,
  TextInput,
  FileInput,
  Alert,
  Stack,
  Table,
  Badge,
  Switch,
  Radio,
  ActionIcon,
  Select,
  Grid,
} from "@mantine/core";
import {
  IconPencil,
  IconUpload,
  IconCheck,
  IconAlertCircle,
  IconSearch,
  IconX,
  IconArrowsSort,
  IconChevronUp,
  IconChevronDown,
} from "@tabler/icons-react";
import { getCompanies, updateCompanyInfo, type AdminUser, type Company } from "../services/authService";
import { getJobOverview, updateJobStatus, type AdminJobOverviewItem } from "../services/jobService";

type SortField = "group" | "title" | "startDate" | "endDate";
type SortDirection = "asc" | "desc" | null;

export default function DashboardPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [company, setCompany] = useState<Company | null>(null); 
  const [_loadingCompany, setLoadingCompany] = useState(false);
  const [jobPosts, setJobPosts] = useState<AdminJobOverviewItem[]>([]);

  // Sorting states
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);

  // Filter states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | null>("All");
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");

  // Edit Modal states
  const [editOpened, setEditOpened] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editLogoFile, setEditLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    // Check authentication state
    const storedUser = sessionStorage.getItem("adminUser");
    if (!storedUser) {
      navigate("/login");
    } else {
      const parsedAdmin: AdminUser = JSON.parse(storedUser);
      setAdmin(parsedAdmin);
      if (parsedAdmin.companyId) {
        setLoadingCompany(true);
        getCompanies()
          .then((companies) => {
            const found = companies.find((c) => c.id === parsedAdmin.companyId);
            setCompany(found || null);
          })
          .catch((err) => console.error("Error loading company info:", err))
          .finally(() => setLoadingCompany(false));
      }

      getJobOverview(parsedAdmin.companyId)
        .then((data) => setJobPosts(data))
        .catch((err) => console.error("Error loading job overview:", err));
    }
  }, [navigate]);

  const handleLogout = () => {
    sessionStorage.removeItem("adminUser");
    navigate("/login");
  };

  // Reactivate Modal states
  const [reactivateOpened, setReactivateOpened] = useState(false);
  const [targetJob, setTargetJob] = useState<AdminJobOverviewItem | null>(null);
  const [dateChoice, setDateChoice] = useState<"current" | "new">("current");
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [reactivating, setReactivating] = useState(false);

  const getTodayStr = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const handleStartDateChange = (val: string) => {
    const todayStr = getTodayStr();
    const validStart = val && val < todayStr ? todayStr : val;
    setNewStartDate(validStart);

    if (newEndDate && newEndDate < validStart) {
      setNewEndDate(validStart);
    }
  };

  const handleEndDateChange = (val: string) => {
    const minEndDate = newStartDate || getTodayStr();
    const validEnd = val && val < minEndDate ? minEndDate : val;
    setNewEndDate(validEnd);
  };

  const handleToggleStatus = (job: AdminJobOverviewItem) => {
    if (job.isActive) {
      // Turning OFF: directly set inactive
      deactivateJob(job.id);
    } else {
      // Turning ON: open reactivate modal
      setTargetJob(job);
      setDateChoice("current");

      const todayStr = getTodayStr();
      const today = new Date();
      const nextMonth = new Date(today);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      const nextMonthStr = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}-${String(nextMonth.getDate()).padStart(2, "0")}`;

      setNewStartDate(todayStr);
      setNewEndDate(nextMonthStr);
      setReactivateOpened(true);
    }
  };

  const deactivateJob = async (jobId: number) => {
    setJobPosts((prev) =>
      prev.map((jp) =>
        jp.id === jobId ? { ...jp, isActive: false, status: "Inactive" } : jp
      )
    );
    try {
      await updateJobStatus(jobId, false);
    } catch (err) {
      console.error("Failed to deactivate job:", err);
      setJobPosts((prev) =>
        prev.map((jp) =>
          jp.id === jobId ? { ...jp, isActive: true, status: "Active" } : jp
        )
      );
    }
  };

  const handleConfirmReactivate = async () => {
    if (!targetJob) return;
    setReactivating(true);

    let start: string | undefined = undefined;
    let end: string | undefined = undefined;

    if (dateChoice === "new") {
      start = newStartDate;
      end = newEndDate;
    }

    try {
      const result = await updateJobStatus(targetJob.id, true, start, end);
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
      setReactiving(false);
    }
  };

  const handleOpenEdit = () => {
    if (company) {
      setEditName(company.name || "");
      setEditPhone(company.phoneNumber || (company as any).companyPhone || "");
      setEditLogoFile(null);
      setSaveError(null);
      setSaveSuccess(null);
      setEditOpened(true);
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company) return;
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const updated = await updateCompanyInfo(
        company.id,
        { name: editName, phoneNumber: editPhone },
        editLogoFile
      );
      setCompany(updated);
      setSaveSuccess("Company information updated successfully!");
      if (admin?.companyId) {
        getJobOverview(admin.companyId)
          .then((data) => setJobPosts(data))
          .catch((err) => console.error("Error loading job overview:", err));
      }
      setTimeout(() => {
        setEditOpened(false);
        setSaveSuccess(null);
      }, 1000);
    } catch (err: any) {
      setSaveError(err.message || "Failed to update company information.");
    } finally {
      setSaving(false);
    }
  };

  // Filtered Job Posts
  const filteredJobs = useMemo(() => {
    return jobPosts.filter((job) => {
      // 1. Search text matches Job Title, Job Group, or ID
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        job.title.toLowerCase().includes(query) ||
        job.group.toLowerCase().includes(query) ||
        String(job.id).includes(query);

      // 2. Status (All / Active / Inactive)
      const matchesStatus =
        !statusFilter ||
        statusFilter === "All" ||
        (statusFilter === "Active" && job.isActive) ||
        (statusFilter === "Inactive" && !job.isActive);

      // 3. Start Date filter (job starts on or after startDateFilter)
      const matchesStartDate =
        !startDateFilter || job.startDate >= startDateFilter;

      // 4. End Date filter (job ends on or before endDateFilter)
      const matchesEndDate =
        !endDateFilter || job.endDate <= endDateFilter;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesStartDate &&
        matchesEndDate
      );
    });
  }, [jobPosts, search, statusFilter, startDateFilter, endDateFilter]);

  const hasActiveFilters = Boolean(
    search.trim() ||
    (statusFilter && statusFilter !== "All") ||
    startDateFilter ||
    endDateFilter
  );

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setStartDateFilter("");
    setEndDateFilter("");
  };

  const handleFilterStartDateChange = (val: string) => {
    setStartDateFilter(val);
    if (endDateFilter && val && endDateFilter < val) {
      setEndDateFilter(val);
    }
  };

  const handleFilterEndDateChange = (val: string) => {
    if (startDateFilter && val && val < startDateFilter) {
      setEndDateFilter(startDateFilter);
    } else {
      setEndDateFilter(val);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortDirection === "asc") {
        setSortDirection("desc");
      } else if (sortDirection === "desc") {
        setSortField(null);
        setSortDirection(null);
      } else {
        setSortDirection("asc");
      }
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  // Sorted Jobs
  const sortedJobs = useMemo(() => {
    if (!sortField || !sortDirection) return filteredJobs;

    return [...filteredJobs].sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (sortField === "id") {
        valA = Number(valA);
        valB = Number(valB);
      } else {
        valA = (valA ?? "").toString().toLowerCase();
        valB = (valB ?? "").toString().toLowerCase();
      }

      if (valA < valB) return sortDirection === "asc" ? -1 : 1;
      if (valA > valB) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredJobs, sortField, sortDirection]);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field || !sortDirection) {
      return <IconArrowsSort size={14} style={{ opacity: 0.65 }} />;
    }
    if (sortDirection === "asc") {
      return <IconChevronUp size={14} style={{ color: "#FEF08A" }} />;
    }
    return <IconChevronDown size={14} style={{ color: "#FEF08A" }} />;
  };

  if (!admin) {
    return (
      <Box
        style={{
          backgroundColor: "#F8FAFC",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text size="xl">Loading admin session...</Text>
      </Box>
    );
  }

  const logoUrl = company?.logo
    ? company.logo.startsWith("http")
      ? company.logo
      : `http://localhost:5000${company.logo}`
    : null;

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      {/* Top Header Panel */}
      <Box className="nav-header px-30" style={{ display: "flex", alignItems: "center" }}>
        <Container size="xl" style={{ width: "100%" }}>
          <Group justify="space-between" align="center">
            {/* Company Information on Nav Left (No card / no border) */}
            <Group gap="sm" align="center">
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={company?.name || "Company Logo"}
                  w={48}
                  h={48}
                  fit="cover"
                  radius="sm"
                  style={{ border: "1px solid #CBD5E1" }}
                />
              ) : (
                <Avatar color="green" radius="sm" size={48}>
                  {company?.name?.[0]?.toUpperCase() || "C"}
                </Avatar>
              )}

              <Box style={{ display: "flex", flexDirection: "column", justifyContent: "center", lineHeight: 1.2 }}>
                <Group gap={6} align="center">
                  <Text className="text-h6" fw={700} c="#16A34A" style={{ lineHeight: 1.1 }}>
                    {company?.name || "N/A"}
                  </Text>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    size="xs"
                    onClick={handleOpenEdit}
                    title="Edit Company Info"
                  >
                    <IconPencil size={14} />
                  </ActionIcon>
                </Group>
                <Text size="xs" c="dimmed" style={{ marginTop: "2px" }}>
                  Phone: {company?.phoneNumber || (company as any)?.companyPhone || "N/A"}
                </Text>
              </Box>
            </Group>

            {/* Admin User Info & Logout */}
            <Group gap="md" align="center">
              <Box style={{ textAlign: "right" }}>
                <Text fw={600} className="text-sm text-body">
                  Logged in: <span style={{ color: "#16A34A" }}>{admin.username}</span>
                </Text>
                <Text className="text-xs" style={{ color: "var(--color-heading-secondary)" }}>
                  {admin.email}
                </Text>
              </Box>
              <button
                type="button"
                className="btn-danger"
                onClick={handleLogout}
              >
                Log Out
              </button>
            </Group>
          </Group>
        </Container>
      </Box>

      {/* Main Content Area */}
      <Container size="xl" py={30}>
        {/* Job Management Table Card */}
        <Paper withBorder radius="md" className="card-paper" p={30} style={{ width: "100%" }}>
          <Group justify="space-between" mb={15} wrap="wrap" gap="sm">
            <Box>
              <Title order={4} className="text-h6 text-heading-primary">
                Job Posts Overview
              </Title>
              <Text size="xs" c="dimmed">
                Showing {sortedJobs.length} of {jobPosts.length} job posts
              </Text>
            </Box>
            <Button
              variant="outline"
              color="green"
              size="xs"
              onClick={() => navigate("/admin/jobs")}
            >
              Cards View
            </Button>
          </Group>

          {/* Filters Bar */}
          <Box mb={20} mt={10}>
            <Grid gutter="sm" align="flex-end">
              <Grid.Col span={{ base: 12, sm: 6, md: 3.25 }}>
                <TextInput
                  label="Search Job Title / Group"
                  placeholder="Search title or group..."
                  leftSection={<IconSearch size={16} />}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  size="sm"
                  rightSection={
                    search ? (
                      <ActionIcon size="xs" variant="transparent" c="dimmed" onClick={() => setSearch("")}>
                        <IconX size={14} />
                      </ActionIcon>
                    ) : null
                  }
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 6, md: 2 }}>
                <Select
                  label="Status"
                  data={[
                    { value: "All", label: "All Status" },
                    { value: "Active", label: "Active" },
                    { value: "Inactive", label: "Inactive" },
                  ]}
                  value={statusFilter}
                  onChange={setStatusFilter}
                  size="sm"
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 6, md: 2.75 }}>
                <TextInput
                  type="date"
                  label="Start Date From"
                  value={startDateFilter}
                  onChange={(e) => handleFilterStartDateChange(e.target.value)}
                  size="sm"
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 6, md: 2.75 }}>
                <TextInput
                  type="date"
                  label="End Date To"
                  value={endDateFilter}
                  min={startDateFilter || undefined}
                  onChange={(e) => handleFilterEndDateChange(e.target.value)}
                  size="sm"
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 12, md: 1.25 }} style={{ display: "flex", justifyContent: "flex-end" }}>
                <Button
                  variant="light"
                  color="orange"
                  size="sm"
                  fullWidth
                  onClick={handleResetFilters}
                  disabled={!hasActiveFilters}
                  title="Reset all filters"
                >
                  Reset
                </Button>
              </Grid.Col>
            </Grid>
          </Box>
          
          <Divider mb={20} />

          <Table.ScrollContainer minWidth={700}>
            <Table highlightOnHover withTableBorder withColumnBorders>
              <Table.Thead style={{ backgroundColor: "var(--color-primary-base)" }}>
                <Table.Tr>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                    #
                  </Table.Th>

                  <Table.Th
                    style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px", cursor: "pointer", userSelect: "none" }}
                    className="text-p"
                    onClick={() => handleSort("group")}
                    title="Sort by Job Group"
                  >
                    <Group gap={6} wrap="nowrap" align="center">
                      <span>Job Group</span>
                      {renderSortIcon("group")}
                    </Group>
                  </Table.Th>

                  <Table.Th
                    style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px", cursor: "pointer", userSelect: "none" }}
                    className="text-p"
                    onClick={() => handleSort("title")}
                    title="Sort by Job Post Title"
                  >
                    <Group gap={6} wrap="nowrap" align="center">
                      <span>Job Post</span>
                      {renderSortIcon("title")}
                    </Group>
                  </Table.Th>

                  <Table.Th
                    style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px", cursor: "pointer", userSelect: "none" }}
                    className="text-p"
                    onClick={() => handleSort("startDate")}
                    title="Sort by Start Date"
                  >
                    <Group gap={6} wrap="nowrap" align="center">
                      <span>Start Date</span>
                      {renderSortIcon("startDate")}
                    </Group>
                  </Table.Th>

                  <Table.Th
                    style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px", cursor: "pointer", userSelect: "none" }}
                    className="text-p"
                    onClick={() => handleSort("endDate")}
                    title="Sort by End Date"
                  >
                    <Group gap={6} wrap="nowrap" align="center">
                      <span>End Date</span>
                      {renderSortIcon("endDate")}
                    </Group>
                  </Table.Th>

                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Status</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Applicants</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Actions</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {sortedJobs.length > 0 ? (
                  sortedJobs.map((job) => (
                    <Table.Tr key={job.id}>
                      <Table.Td className="text-p" style={{ fontWeight: 600 }}>{job.id}</Table.Td>
                      <Table.Td className="text-p">{job.group}</Table.Td>
                      <Table.Td className="text-p" style={{ fontWeight: 600 }}>{job.title}</Table.Td>
                      <Table.Td className="text-p">{job.startDate}</Table.Td>
                      <Table.Td className="text-p">{job.endDate}</Table.Td>
                      <Table.Td className="text-p">
                        <Group gap="xs" wrap="nowrap">
                          <Switch
                            checked={job.isActive}
                            onChange={() => handleToggleStatus(job)}
                            color="green"
                            size="sm"
                            aria-label={`Toggle job status for ${job.title}`}
                          />
                          <Badge color={job.isActive ? "green" : "gray"} radius="sm">
                            {job.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </Group>
                      </Table.Td>
                      <Table.Td className="text-p">
                        <Group gap="xs" wrap="nowrap">
                          <Button
                            variant="subtle"
                            color="blue"
                            size="compact-sm"
                            onClick={() => navigate(`/admin/jobs/${job.id}/applicants`)}
                            style={{ textDecoration: "underline" }}
                          >
                            {job.applicants} {job.applicants === 1 ? "applicant" : "applicants"}
                          </Button>
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Button
                            variant="light"
                            color="green"
                            size="compact-sm"
                            onClick={() => navigate(`/admin/jobs/${job.id}/edit`)}
                          >
                            Edit
                        </Button>
                      </Table.Td>
                    </Table.Tr>
                  ))
                ) : (
                  <Table.Tr>
                    <Table.Td colSpan={8} style={{ textAlign: "center", padding: "30px 20px" }} className="text-p">
                      <Stack align="center" gap="xs">
                        <Text fw={600} size="sm">
                          {hasActiveFilters
                            ? "No job posts match the selected filters."
                            : "No job posts found for this company."}
                        </Text>
                        {hasActiveFilters && (
                          <Button variant="light" color="orange" size="xs" onClick={handleResetFilters}>
                            Clear Filters
                          </Button>
                        )}
                      </Stack>
                    </Table.Td>
                  </Table.Tr>
                )}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Paper>
      </Container>

      {/* Edit Company Information Modal */}
      <Modal
        opened={editOpened}
        onClose={() => setEditOpened(false)}
        title="Edit Company Information"
        centered
        radius="md"
        size="md"
      >
        <form onSubmit={handleSaveCompany}>
          <Stack gap="md">
            {saveError && (
              <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md">
                {saveError}
              </Alert>
            )}

            {saveSuccess && (
              <Alert icon={<IconCheck size={16} />} color="green" radius="md">
                {saveSuccess}
              </Alert>
            )}

            <TextInput
              label="Company Name"
              placeholder="Enter company name"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />

            <TextInput
              label="Phone Number"
              placeholder="Enter company phone number"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />

            <FileInput
              label="Update Company Logo"
              placeholder="Choose image file"
              accept="image/*"
              leftSection={<IconUpload size={16} />}
              value={editLogoFile}
              onChange={setEditLogoFile}
              clearable
            />

            <Group justify="flex-end" mt="md">
              <Button variant="default" onClick={() => setEditOpened(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving} className="btn-primary">
                Save Changes
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>

      {/* Reactivate Job Modal */}
      <Modal
        opened={reactivateOpened}
        onClose={() => {
          setReactivateOpened(false);
          setTargetJob(null);
        }}
        title={`Reactivate Job Posting`}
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
                This job is currently <strong>Inactive / Expired</strong>. Please select how you want to update its posting dates:
              </Text>
            </Box>

            <Paper p="xs" withBorder bg="#F8FAFC" radius="sm">
              <Group justify="space-between">
                <Text size="xs" fw={600} c="dimmed">Current Start Date: <strong>{targetJob.startDate}</strong></Text>
                <Text size="xs" fw={600} c="dimmed">Current End Date: <strong>{targetJob.endDate}</strong></Text>
              </Group>
            </Paper>

            <Radio.Group
              value={dateChoice}
              onChange={(val) => setDateChoice(val as "current" | "new")}
              name="dateChoice"
              label="Select Action"
            >
              <Stack gap="xs" mt="xs">
                <Radio
                  value="current"
                  label="Keep current dates (do not change start or end date)"
                />
                <Radio
                  value="new"
                  label="Set new start and end dates"
                />
              </Stack>
            </Radio.Group>

            {dateChoice === "new" && (
              <Group grow mt="xs">
                <TextInput
                  type="date"
                  label="New Start Date"
                  value={newStartDate}
                  min={getTodayStr()}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  required
                />
                <TextInput
                  type="date"
                  label="New End Date"
                  value={newEndDate}
                  min={newStartDate || getTodayStr()}
                  onChange={(e) => handleEndDateChange(e.target.value)}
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
              <Button
                color="green"
                loading={reactivating}
                onClick={handleConfirmReactivate}
              >
                Confirm Reactivate
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </Box>
  );
}
