import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Loader,
  Modal,
  NumberInput,
  Paper,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { IconAlertTriangle, IconArrowDown, IconArrowUp, IconSelector } from "@tabler/icons-react";
import type { CompanyPlanRow, PlanStatus } from "../types/super";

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
  // TODO: when the super admin login is ready, redirect to it here if nobody is logged in.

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
        <Title order={3} fw={700} c="#1E293B" mb={20} style={{ fontSize: "1.25rem" }}>
          Super Admin Dashboard
        </Title>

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
                          <Text size="sm" fw={600} c="#1E293B">
                            {row.companyName}
                          </Text>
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
                            color="green"
                            radius="md"
                            onClick={() => openManage(row)}
                          >
                            Manage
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
                  ? `Current end date: ${formatDate(selected.endDate)}${
                      daysToAdd > 0 ? `  →  New end date: ${previewEndDate(selected, daysToAdd)}` : ""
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
    </Box>
  );
}

export default SuperDashboard;