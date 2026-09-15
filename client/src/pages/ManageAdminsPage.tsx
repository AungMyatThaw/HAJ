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
  Paper,
  Select,
  ActionIcon,
  Tooltip,
  ScrollArea,
  Divider,
} from "@mantine/core";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconSearch,
  IconChevronDown,
  IconSitemap,
  IconKey,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import { getJobOverview } from "../services/jobService";
import { getCurrentAdmin } from "../utils/auth";
import { isChiefAdminUser } from "../utils/adminCheck";
import { getCompanyById, isCompanyProfileComplete } from "../services/companyService";
import AdminSiteHeader from "../components/AdminSiteHeader";
import AdminTabs from "../components/AdminTabs";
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

export default function ManageAdminsPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);

  // ── Admin Management State ────────────────────────────
  const [adminsList, setAdminsList] = useState<AdminUser[]>([]);
  const [allJobGroups, setAllJobGroups] = useState<string[]>([]);
  const [totalJobs, setTotalJobs] = useState<number>(0);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminFilterJobGroups, setAdminFilterJobGroups] = useState<string[]>([]);
  const [selectedAdminFilterGroup, setSelectedAdminFilterGroup] = useState<string | null>(null);
  const [companyPrefix, setCompanyPrefix ] = useState<string>("");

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

  const fetchAdminManagementData = (currentCompanyId?: number) => {
    getAdmins(currentCompanyId)
      .then((data) => setAdminsList(data))
      .catch((err) => console.error("Error loading admins:", err));

    getJobGroups(currentCompanyId)
      .then((data) => setAllJobGroups(data))
      .catch((err) => console.error("Error loading job groups:", err));
  };

  useEffect(() => {
    const currentAdmin = getCurrentAdmin();
    if (!currentAdmin) {
      navigate("/login");
      return;
    }
    if (!isChiefAdminUser(currentAdmin)) {
      navigate("/dashboard");
      return;
    }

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
          setCompanyPrefix(comp?.prefix || "");
          fetchAdminManagementData(currentAdmin.companyId);
          getJobOverview(currentAdmin.companyId || undefined)
            .then((jobs) => setTotalJobs(jobs.length))
            .catch(() => {});
        }
      })
      .catch(() => {
        navigate("/admin/company/new");
      });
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

  // ── Modal Handlers for Admin Management ───────────────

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
    setNewAdminUsername(getNextAdminUsername(companyPrefix, adminsList));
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
        companyId: admin?.companyId,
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
      const res = await createJobGroup(newJobGroupName.trim(), admin?.companyId);
      setAllJobGroups(res.groups || [...allJobGroups, newJobGroupName.trim()]);
      setNewJobGroupName("");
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

  function getNextAdminUsername(prefix: string, existingAdmins: AdminUser[]): string {
  const pattern = new RegExp(`^${prefix}-admin(\\d+)$`, "i");
  let maxNum = 0;
  existingAdmins.forEach((a) => {
    const match = a.username?.match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  const nextNum = maxNum + 1;
  return `${prefix}-admin${String(nextNum).padStart(3, "0")}`;
}

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminSiteHeader />

      <Container size="xl" py={32}>
        <Title order={2} fw={700} c="#1E293B" mb={16}>
          {isChiefAdmin ? "Chief Admin Dashboard" : "Admin Dashboard"}
        </Title>

        <AdminTabs />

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
                            <Text size="xs" c="dimmed">
                              No job groups assigned
                            </Text>
                          )}
                        </Group>
                      </Table.Td>
                      <Table.Td style={{ padding: "12px 14px" }}>
                        <Group gap={8} justify="center" wrap="nowrap">
                          {/* 1. Change Assigned Job Groups */}
                          <Tooltip label="Change Job Groups" withArrow position="top">
                            <ActionIcon
                              variant="subtle"
                              color="dark"
                              size={32}
                              radius="md"
                              onClick={() => handleOpenAssignedGroups(ad)}
                              aria-label="Change Job Groups"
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
      </Container>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 1: CREATE ADMIN                               */}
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
            value={newAdminUsername}
            readOnly
            disabled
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
      {/* MODAL 2: CREATE JOB GROUP                           */}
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
            label="Job Group Name :"
            placeholder="Enter job group name"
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

          {/* ── Existing Job Groups List ── */}
          <Divider label={<Text size="xs" fw={600} c="dimmed">Existing Job Groups</Text>} labelPosition="center" />

          <ScrollArea h={180} offsetScrollbars scrollbarSize={6}>
            {allJobGroups.length === 0 ? (
              <Text size="sm" c="dimmed" ta="center" py="md">
                No job groups created yet.
              </Text>
            ) : (
              <Stack gap={6}>
                {allJobGroups.map((grp, idx) => (
                  <Group
                    key={idx}
                    px={12}
                    py={8}
                    style={{
                      borderRadius: 8,
                      background: "#F8FAFC",
                      border: "1px solid #E2E8F0",
                    }}
                    justify="space-between"
                  >
                    <Group gap={8}>
                      <Box
                        w={8}
                        h={8}
                        style={{ borderRadius: "50%", background: "#4F7EF7", flexShrink: 0 }}
                      />
                      <Text size="sm" fw={500}>{grp}</Text>
                    </Group>
                    <Badge size="xs" variant="light" color="blue" radius="sm">
                      Group {idx + 1}
                    </Badge>
                  </Group>
                ))}
              </Stack>
            )}
          </ScrollArea>
        </Stack>
      </Modal>

      {/* ─────────────────────────────────────────────────── */}
      {/* MODAL 3: ASSIGNED JOB GROUPS                        */}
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
      {/* MODAL 4: RESET PASSWORD                             */}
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
      {/* MODAL 5: DELETE ADMIN ACCOUNT                       */}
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
    </Box>
  );
}
