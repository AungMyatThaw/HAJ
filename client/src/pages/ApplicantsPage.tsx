import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Container,
  Paper,
  Title,
  Text,
  Button,
  Group,
  Box,
  Divider,
  Table,
  Badge,
  Checkbox,
  Modal,
  Stack,
  Alert,
  Select,
  TextInput,
  ActionIcon,
  Tooltip,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconDownload,
  IconFileZip,
  IconTrash,
  IconAlertCircle,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconLock,
  IconSearch,
  IconRefresh,
} from "@tabler/icons-react";

export interface Applicant {
  id: number;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  gender?: string;
  age?: string;
  cvPath: string;
  appliedAt: string;
}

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

export default function ApplicantsPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const [jobTitle, setJobTitle] = useState<string>("Loading...");
  const [isJobActive, setIsJobActive] = useState<boolean>(false);
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // ── Filters state ─────────────────────────────────────
  const [filterSearch, setFilterSearch] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterGender, setFilterGender] = useState<string | null>(null);
  const [filterMinAge, setFilterMinAge] = useState<string>("");
  const [filterMaxAge, setFilterMaxAge] = useState<string>("");

  // Selection & deletion state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteModalOpened, setDeleteModalOpened] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  // ── Pagination state ──────────────────────────────────
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState("10");
  const [goToInput, setGoToInput] = useState("");

  useEffect(() => {
    // Check authentication state
    const storedUser = sessionStorage.getItem("adminUser");
    if (!storedUser) {
      navigate("/login");
      return;
    }

    if (jobId) {
      fetch(`http://localhost:5000/api/applications/job/${jobId}`)
        .then((res) => {
          if (!res.ok) throw new Error("Failed to load applicants.");
          return res.json();
        })
        .then((data) => {
          setJobTitle(data.jobTitle || `Job Post #${jobId}`);
          setIsJobActive(data.isActive ?? false);
          setApplicants(data.applicants || []);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [jobId, navigate]);

  // ── Filter logic ──────────────────────────────────────
  const filteredApplicants = useMemo(() => {
    return applicants.filter((app) => {
      // 1. Text search: name, email, phone (starts with query)
      if (filterSearch.trim()) {
        const query = filterSearch.toLowerCase().trim();
        const matchName =
          (app.name || "").toLowerCase().startsWith(query) ||
          (app.name || "").toLowerCase().split(/\s+/).some((w) => w.startsWith(query));
        const matchEmail = (app.email || "").toLowerCase().startsWith(query);
        const matchPhone = (app.phone || "").toLowerCase().startsWith(query);
        if (!matchName && !matchEmail && !matchPhone) {
          return false;
        }
      }

      // 2. Date Filter
      if (filterDate) {
        if (!app.appliedAt) return false;
        const appDate = new Date(app.appliedAt);
        if (isNaN(appDate.getTime())) return false;
        const year = appDate.getFullYear();
        const month = String(appDate.getMonth() + 1).padStart(2, "0");
        const day = String(appDate.getDate()).padStart(2, "0");
        const appDateFormatted = `${year}-${month}-${day}`;
        if (appDateFormatted !== filterDate) {
          return false;
        }
      }

      // 3. Gender Filter
      if (filterGender && filterGender !== "all") {
        if ((app.gender || "").toLowerCase() !== filterGender.toLowerCase()) {
          return false;
        }
      }

      // 4. Age limitation number range
      const appAge = Number(app.age);
      if (filterMinAge.trim() !== "") {
        const min = Number(filterMinAge);
        if (!isNaN(min)) {
          if (isNaN(appAge) || appAge < min) return false;
        }
      }

      if (filterMaxAge.trim() !== "") {
        const max = Number(filterMaxAge);
        if (!isNaN(max)) {
          if (isNaN(appAge) || appAge > max) return false;
        }
      }

      return true;
    });
  }, [applicants, filterSearch, filterDate, filterGender, filterMinAge, filterMaxAge]);

  const hasActiveFilters =
    Boolean(filterSearch.trim()) ||
    Boolean(filterDate) ||
    Boolean(filterGender && filterGender !== "all") ||
    filterMinAge.trim() !== "" ||
    filterMaxAge.trim() !== "";

  const handleResetFilters = () => {
    setFilterSearch("");
    setFilterDate("");
    setFilterGender(null);
    setFilterMinAge("");
    setFilterMaxAge("");
    setPage(1);
  };

  const pageSizeNum = Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredApplicants.length / pageSizeNum));
  const paginatedApplicants = useMemo(() => {
    const start = (page - 1) * pageSizeNum;
    return filteredApplicants.slice(start, start + pageSizeNum);
  }, [filteredApplicants, page, pageSizeNum]);

  const pageNumbers = useMemo(() => getPaginationRange(page, totalPages), [page, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, filterSearch, filterDate, filterGender, filterMinAge, filterMaxAge]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const handleGoToPage = () => {
    const target = Number(goToInput);
    if (!Number.isInteger(target) || target < 1 || target > totalPages) return;
    setPage(target);
    setGoToInput("");
  };

  const getCvFileName = (cvPath: string) => {
    if (!cvPath) return "N/A";
    const parts = cvPath.split("/");
    return parts[parts.length - 1] || cvPath;
  };

  const getCvUrl = (cvPath: string) => {
    if (!cvPath) return "#";
    if (cvPath.startsWith("http")) return cvPath;
    return `http://localhost:5000${cvPath}`;
  };

  const allSelected =
    !isJobActive &&
    paginatedApplicants.length > 0 &&
    paginatedApplicants.every((a) => selectedIds.includes(a.id));

  const someSelected =
    !isJobActive &&
    paginatedApplicants.some((a) => selectedIds.includes(a.id)) &&
    !allSelected;

  const handleToggleSelectAll = () => {
    if (isJobActive) return;
    if (allSelected) {
      const paginatedIdSet = new Set(paginatedApplicants.map((a) => a.id));
      setSelectedIds((prev) => prev.filter((id) => !paginatedIdSet.has(id)));
    } else {
      const newIds = new Set([...selectedIds, ...paginatedApplicants.map((a) => a.id)]);
      setSelectedIds(Array.from(newIds));
    }
  };

  const handleToggleSelect = (id: number) => {
    if (isJobActive) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirmDelete = async () => {
    if (selectedIds.length === 0 || isJobActive) return;
    setDeleting(true);
    try {
      const res = await fetch("http://localhost:5000/api/applications", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      if (!res.ok) {
        throw new Error("Failed to delete applicant(s).");
      }
      setApplicants((prev) => prev.filter((app) => !selectedIds.includes(app.id)));
      setSelectedIds([]);
      setDeleteModalOpened(false);
    } catch (err: any) {
      console.error("Delete error:", err);
      alert(err.message || "An error occurred while deleting applicants.");
    } finally {
      setDeleting(false);
    }
  };

  const formatGender = (g?: string) => {
    if (!g) return "N/A";
    return g.charAt(0).toUpperCase() + g.slice(1).toLowerCase();
  };

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      {/* Top Navigation Bar */}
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
            <Title order={3} fw={800} size="lg" c="#1E293B">
              Job Applicants Management
            </Title>
            <Button
              variant="subtle"
              color="gray"
              leftSection={<IconArrowLeft size={18} />}
              onClick={() => navigate("/dashboard")}
            >
              Back to Dashboard
            </Button>
          </Group>
        </Container>
      </Box>

      {/* Main Content Area */}
      <Container size="xl" py={32}>
        {/* Header Section */}
        <Group justify="space-between" align="center" mb={20} wrap="wrap">
          <Box>
            <Title order={2} fw={700} c="#1E293B">
              {jobTitle}
            </Title>
            <Group gap={8} mt={4} align="center">
              <Badge
                color={isJobActive ? "green" : "gray"}
                variant="light"
                size="md"
                radius="sm"
                leftSection={isJobActive ? <IconLock size={12} /> : undefined}
              >
                {isJobActive ? "Status: Active (Deletion Locked)" : "Status: Inactive (Deletion Unlocked)"}
              </Badge>
              <Text size="sm" c="dimmed">
                • {applicants.length} Total Applicant{applicants.length !== 1 ? "s" : ""}
              </Text>
            </Group>
          </Box>
        </Group>

        {isJobActive && (
          <Alert icon={<IconAlertCircle size={16} />} color="blue" radius="md" mb={20}>
            This job post is currently <strong>Active</strong>. To delete applicant records, the job post must first be <strong>deactivated / set to Inactive</strong> on the Dashboard.
          </Alert>
        )}

        {/* Applicants Table Card */}
        <Paper withBorder radius="md" p="lg" bg="#FFFFFF">
          {/* Table header row: title left, Delete & Download All buttons right */}
          <Group justify="space-between" align="center" mb={16} wrap="wrap">
            <Text fw={700} size="lg" c="#1E293B">
              Applicants List
            </Text>
            <Group gap="xs">
              <Tooltip
                label={
                  isJobActive
                    ? "Cannot delete applicants while job is Active"
                    : selectedIds.length === 0
                    ? "Select applicants to delete"
                    : "Delete selected applicants"
                }
                withArrow
                position="top"
              >
                <span>
                  <Button
                    variant="outline"
                    color="red"
                    size="sm"
                    radius="md"
                    leftSection={<IconTrash size={16} />}
                    disabled={isJobActive || selectedIds.length === 0 || deleting || applicants.length === 0}
                    onClick={() => setDeleteModalOpened(true)}
                  >
                    Delete {selectedIds.length > 0 ? `(${selectedIds.length})` : ""}
                  </Button>
                </span>
              </Tooltip>

              <Button
                component="a"
                href={`http://localhost:5000/api/applications/job/${jobId}/download-zip`}
                download
                size="sm"
                radius="md"
                variant="filled"
                color="green"
                leftSection={<IconFileZip size={16} />}
                disabled={applicants.length === 0 || loading}
              >
                Download All CVs
              </Button>
            </Group>
          </Group>

          {/* ── Filter Bar Section ─────────────────────────── */}
          <Group gap={8} mb={16} align="center" wrap="wrap" justify="flex-end">
            {/* 1. Search Input: Name, Email, Phone */}
            <TextInput
              placeholder="Search name, email, phone..."
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              size="sm"
              radius="md"
              leftSection={<IconSearch size={14} color="#94A3B8" />}
              styles={{ input: { borderColor: "#CBD5E1", minWidth: 200 } }}
            />

            {/* 2. Applied Date Filter */}
            <TextInput
              placeholder="Applied Date"
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              size="sm"
              radius="md"
              styles={{ input: { borderColor: "#CBD5E1", minWidth: 140 } }}
              aria-label="Filter by applied date"
            />

            {/* 3. Gender Dropdown */}
            <Select
              placeholder="Gender"
              data={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
              ]}
              value={filterGender}
              onChange={setFilterGender}
              clearable
              size="sm"
              radius="md"
              rightSection={<IconChevronDown size={14} />}
              styles={{ input: { borderColor: "#CBD5E1", minWidth: 110, width: 110 } }}
            />

            {/* 4. Age Limitation Number Range */}
            <Group gap={4} align="center">
              <TextInput
                placeholder="Min Age"
                type="number"
                min={0}
                max={120}
                value={filterMinAge}
                onChange={(e) => setFilterMinAge(e.target.value)}
                size="sm"
                radius="md"
                w={85}
                styles={{ input: { borderColor: "#CBD5E1" } }}
                aria-label="Minimum age"
              />
              <Text size="sm" c="dimmed">
                -
              </Text>
              <TextInput
                placeholder="Max Age"
                type="number"
                min={0}
                max={120}
                value={filterMaxAge}
                onChange={(e) => setFilterMaxAge(e.target.value)}
                size="sm"
                radius="md"
                w={85}
                styles={{ input: { borderColor: "#CBD5E1" } }}
                aria-label="Maximum age"
              />
            </Group>

            {/* 5. Reset Filters Button (Icon only, never disabled) */}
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

          <Divider mb={16} />

          {loading ? (
            <Text size="sm" c="dimmed" p="md">Loading applicants data...</Text>
          ) : error ? (
            <Text size="sm" c="red" p="md">
              {error}
            </Text>
          ) : (
            <Table.ScrollContainer minWidth={900}>
              <Table withTableBorder withColumnBorders style={{ backgroundColor: "#FFFFFF" }}>
                <Table.Thead style={{ backgroundColor: "#16A34A" }}>
                  <Table.Tr>
                    <Table.Th style={{ width: 44, textAlign: "center", padding: "12px 10px" }}>
                      <Tooltip
                        label={isJobActive ? "Cannot select while job is Active" : "Select all on this page"}
                        withArrow
                        position="top"
                      >
                        <div>
                          <Checkbox
                            checked={allSelected}
                            indeterminate={someSelected}
                            onChange={handleToggleSelectAll}
                            disabled={isJobActive || paginatedApplicants.length === 0}
                            color="green"
                            aria-label="Select all applicants on page"
                            styles={{
                              input: { cursor: isJobActive ? "not-allowed" : "pointer" },
                            }}
                          />
                        </div>
                      </Tooltip>
                    </Table.Th>
                    <Table.Th
                      style={{
                        color: "#FFFFFF",
                        fontWeight: 700,
                        padding: "12px 14px",
                        width: 50,
                        textAlign: "center",
                      }}
                    >
                      #
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px" }}>
                      Name
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px" }}>
                      Email
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px" }}>
                      Phone
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px", textAlign: "center", width: 100 }}>
                      Gender
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px", textAlign: "center", width: 80 }}>
                      Age
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px" }}>
                      Applied Date
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 14px" }}>
                      CV File
                    </Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {paginatedApplicants.length > 0 ? (
                    paginatedApplicants.map((app, idx) => (
                      <Table.Tr key={app.id}>
                        <Table.Td style={{ textAlign: "center", padding: "10px" }}>
                          <Tooltip
                            label={isJobActive ? "Cannot select while job is Active" : "Select applicant"}
                            withArrow
                            position="top"
                          >
                            <div>
                              <Checkbox
                                checked={selectedIds.includes(app.id)}
                                onChange={() => handleToggleSelect(app.id)}
                                disabled={isJobActive}
                                color="green"
                                aria-label={`Select applicant ${app.name}`}
                                styles={{
                                  input: { cursor: isJobActive ? "not-allowed" : "pointer" },
                                }}
                              />
                            </div>
                          </Tooltip>
                        </Table.Td>
                        <Table.Td
                          style={{
                            textAlign: "center",
                            padding: "11px 14px",
                            color: "#374151",
                            fontWeight: 500,
                          }}
                        >
                          {(page - 1) * pageSizeNum + idx + 1}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", fontWeight: 600, color: "#1E293B" }}>
                          {app.name}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>{app.email}</Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>{app.phone}</Table.Td>
                        <Table.Td style={{ padding: "11px 14px", textAlign: "center", color: "#374151" }}>
                          <Badge
                            variant="light"
                            color={
                              (app.gender || "").toLowerCase() === "female"
                                ? "pink"
                                : (app.gender || "").toLowerCase() === "male"
                                ? "blue"
                                : "gray"
                            }
                            radius="sm"
                            size="sm"
                          >
                            {formatGender(app.gender)}
                          </Badge>
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", textAlign: "center", color: "#374151", fontWeight: 500 }}>
                          {app.age || "N/A"}
                        </Table.Td>
                        <Table.Td style={{ padding: "11px 14px", color: "#374151" }}>
                          {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : "N/A"}
                        </Table.Td>
                        {/* CV File Name — clickable download link */}
                        <Table.Td style={{ padding: "11px 14px" }}>
                          <Button
                            component="a"
                            href={getCvUrl(app.cvPath)}
                            target="_blank"
                            download={getCvFileName(app.cvPath)}
                            variant="subtle"
                            size="xs"
                            leftSection={<IconDownload size={14} />}
                            styles={{
                              root: {
                                color: "#2563EB",
                                fontWeight: 500,
                                textDecoration: "underline",
                                textUnderlineOffset: "3px",
                                padding: "4px 8px",
                              },
                            }}
                          >
                            {getCvFileName(app.cvPath)}
                          </Button>
                        </Table.Td>
                      </Table.Tr>
                    ))
                  ) : (
                    <Table.Tr>
                      <Table.Td colSpan={9} style={{ textAlign: "center", padding: "20px", color: "#94A3B8" }}>
                        No applicants found.
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}

          {/* ── Pagination Controls ────── */}
          {filteredApplicants.length > 0 && (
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
        </Paper>
      </Container>

      {/* Delete Confirmation Modal */}
      <Modal
        opened={deleteModalOpened}
        onClose={() => setDeleteModalOpened(false)}
        title={<Text fw={700} size="md">Delete Applicants Data</Text>}
        centered
        radius="md"
        size="sm"
      >
        <Stack gap="md">
          <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md">
            Are you sure you want to delete <strong>{selectedIds.length}</strong> selected applicant
            {selectedIds.length > 1 ? "s" : ""}? This action cannot be undone.
          </Alert>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDeleteModalOpened(false)}>
              Cancel
            </Button>
            <Button color="red" loading={deleting} onClick={handleConfirmDelete}>
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
}
