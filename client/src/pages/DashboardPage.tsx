import { useEffect, useState } from "react";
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

} from "@mantine/core";
import { IconPencil, IconUpload, IconCheck, IconAlertCircle } from "@tabler/icons-react";
import { getCompanies, updateCompanyInfo, type AdminUser, type Company } from "../services/authService";
import { getJobOverview, type AdminJobOverviewItem } from "../services/jobService";
import { getCurrentAdmin, clearCurrentAdmin } from "../utils/auth";

export default function DashboardPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [_loadingCompany, setLoadingCompany] = useState(false);
  const [jobPosts, setJobPosts] = useState<AdminJobOverviewItem[]>([]);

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
    const currentAdmin = getCurrentAdmin();
    if (!currentAdmin) {
      navigate("/login");
    } else {
      setAdmin(currentAdmin);
      if (currentAdmin.companyId) {
        setLoadingCompany(true);
        getCompanies()
          .then((companies) => {
            const found = companies.find((c) => c.id === currentAdmin.companyId);
            setCompany(found || null);
          })
          .catch((err) => console.error("Error loading company info:", err))
          .finally(() => setLoadingCompany(false));
      }

      getJobOverview()
        .then((data) => setJobPosts(data))
        .catch((err) => console.error("Error loading job overview:", err));
    }
  }, [navigate]);

  const handleLogout = () => {
    clearCurrentAdmin();
    navigate("/login");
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
      setTimeout(() => {
        setEditOpened(false);
        setSaveSuccess(null);
      }, 1000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update company information.";
      setSaveError(msg);
    } finally {
      setSaving(false);
    }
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
          <Group justify="space-between" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Box>
              <Title order={2} className="text-h6 text-heading-primary" style={{ fontWeight: 800 }}>
                Job Portal Admin Console
              </Title>
              <Text className="text-xs text-dimmed">
                Control panel & overview
              </Text>
            </Box>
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
      <Container size="xl" py={40}>


        {/* Company Profile Card (Full Width) */}
        <Paper withBorder radius="md" className="card-paper" p={30} style={{ width: "100%" }}>
          <Group justify="space-between" align="center" mb={15}>
            <Title order={4} className="text-h6 text-heading-primary">
              Company Information
            </Title>
            <Button
              variant="outline"
              color="green"
              size="xs"
              leftSection={<IconPencil size={16} />}
              onClick={handleOpenEdit}
            >
              Edit Information
            </Button>
          </Group>
          <Divider mb={20} />

          <Group align="flex-start" gap="xl">
            <Box>
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={company?.name || "Company Logo"}
                  w={100}
                  h={100}
                  fit="cover"
                  radius="md"
                  style={{ border: "1px solid #CBD5E1" }}
                />
              ) : (
                <Avatar color="green" radius="md" size={100}>
                  {company?.name?.[0]?.toUpperCase() || "C"}
                </Avatar>
              )}
            </Box>

            <Box style={{ flex: 1 }}>
              <Box mb="md">
                <Text className="text-sm" c="dimmed">Company Name</Text>
                <Text className="text-h6" fw={700} c="#16A34A">
                  {company?.name || "N/A"}
                </Text>
              </Box>

              <Box>
                <Text className="text-sm" c="dimmed">Company Phone Number</Text>
                <Text className="text-h6" fw={600} c="#334155">
                  {company?.phoneNumber || (company as any)?.companyPhone || "N/A"}
                </Text>
              </Box>
            </Box>
          </Group>
        </Paper>

        {/* Job Management Table Card */}
        <Paper withBorder radius="md" className="card-paper" p={30} mt={30} style={{ width: "100%" }}>
          <Group justify="space-between" mb={15}>
            <Title order={4} className="text-h6 text-heading-primary">
              Job Posts Overview
            </Title>
            <Button
              variant="outline"
              color="green"
              size="xs"
              onClick={() => navigate("/admin/jobs")}
            >
              Cards View
            </Button>
          </Group>

          
          <Divider mb={20} />

          <Table.ScrollContainer minWidth={700}>
            <Table highlightOnHover withTableBorder withColumnBorders>
              <Table.Thead style={{ backgroundColor: "var(--color-primary-base)" }}>
                <Table.Tr>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">#</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Job Group</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Job Post</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Start Date</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">End Date</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Status</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Applicants</Table.Th>
                  <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">Actions</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {jobPosts.length > 0 ? (
                  jobPosts.map((job) => (
                    <Table.Tr key={job.id}>
                      <Table.Td className="text-p" style={{ fontWeight: 600 }}>{job.id}</Table.Td>
                      <Table.Td className="text-p">{job.group}</Table.Td>
                      <Table.Td className="text-p" style={{ fontWeight: 600 }}>{job.title}</Table.Td>
                      <Table.Td className="text-p">{job.startDate}</Table.Td>
                      <Table.Td className="text-p">{job.endDate}</Table.Td>
                      <Table.Td className="text-p">
                        <Badge color={job.status === "Active" ? "green" : "gray"} radius="sm">
                          {job.status}
                        </Badge>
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
                    <Table.Td colSpan={7} style={{ textAlign: "center", padding: "20px" }} className="text-p">
                      No job posts found.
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
    </Box>
  );
}