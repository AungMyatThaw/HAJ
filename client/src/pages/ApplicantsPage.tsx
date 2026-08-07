import { useEffect, useState } from "react";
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
} from "@mantine/core";
import { IconArrowLeft, IconDownload, IconFileText } from "@tabler/icons-react";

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

export default function ApplicantsPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const [jobTitle, setJobTitle] = useState<string>("Loading...");
  const [applicants, setApplicants] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Check authentication state
    const storedUser = sessionStorage.getItem("adminUser");
    if (!storedUser) {
      navigate("/login");
      return;
    }

    if (jobId) {
      fetch(`http://localhost:5000/api/applicants/job/${jobId}`)
        .then((res) => {
          if (!res.ok) throw new Error("Failed to load applicants.");
          return res.json();
        })
        .then((data) => {
          setJobTitle(data.jobTitle || `Job Post #${jobId}`);
          setApplicants(data.applicants || []);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [jobId, navigate]);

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

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      {/* Top Navigation Bar */}
      <Box className="nav-header px-30" style={{ display: "flex", alignItems: "center" }}>
        <Container size="xl" style={{ width: "100%" }}>
          <Group justify="space-between" align="center">
            <Title order={3} className="text-h6 text-heading-primary" style={{ fontWeight: 800 }}>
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
      <Container size="xl" py={40}>
        {/* Header Title Section */}
        <Paper withBorder radius="md" className="card-paper" p={30} mb={30}>
          <Group justify="space-between" align="center">
            <Box>
              <Text className="text-sm text-dimmed" mb={4}>
                Job Post Title
              </Text>
              <Title order={2} className="text-h2 text-heading-primary" style={{ color: "#16A34A" }}>
                {jobTitle}
              </Title>
            </Box>
            <Badge color="green" size="lg" radius="sm">
              Total Applicants: {applicants.length}
            </Badge>
          </Group>
        </Paper>

        {/* Applicants Table Card */}
        <Paper withBorder radius="md" className="card-paper" p={30}>
          <Title order={4} mb={15} className="text-h6 text-heading-primary">
            Applicants List
          </Title>
          <Divider mb={20} />

          {loading ? (
            <Text className="text-p text-dimmed">Loading applicants data...</Text>
          ) : error ? (
            <Text className="text-p" style={{ color: "red" }}>
              {error}
            </Text>
          ) : (
            <Table.ScrollContainer minWidth={700}>
              <Table highlightOnHover withTableBorder withColumnBorders radius="md">
                <Table.Thead style={{ backgroundColor: "var(--color-primary-base)" }}>
                  <Table.Tr>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                      Name
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                      Email
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                      Phone
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                      Applied Date
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                      CV File Name
                    </Table.Th>
                    <Table.Th style={{ color: "#FFFFFF", fontWeight: 700, padding: "12px 16px" }} className="text-p">
                      Download
                    </Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {applicants.length > 0 ? (
                    applicants.map((app) => (
                      <Table.Tr key={app.id}>
                        <Table.Td className="text-p" style={{ fontWeight: 600 }}>
                          {app.name}
                        </Table.Td>
                        <Table.Td className="text-p">{app.email}</Table.Td>
                        <Table.Td className="text-p">{app.phone}</Table.Td>
                        <Table.Td className="text-p">
                          {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : "N/A"}
                        </Table.Td>
                        <Table.Td className="text-p">
                          <Group gap={6}>
                            <IconFileText size={16} color="var(--color-heading-secondary)" />
                            <Text className="text-p">{getCvFileName(app.cvPath)}</Text>
                          </Group>
                        </Table.Td>
                        <Table.Td className="text-p">
                          <Button
                            component="a"
                            href={getCvUrl(app.cvPath)}
                            target="_blank"
                            download={getCvFileName(app.cvPath)}
                            size="xs"
                            className="btn-primary"
                            leftSection={<IconDownload size={14} />}
                          >
                            Download CV
                          </Button>
                        </Table.Td>
                      </Table.Tr>
                    ))
                  ) : (
                    <Table.Tr>
                      <Table.Td colSpan={6} style={{ textAlign: "center", padding: "20px" }} className="text-p">
                        No applicants found for this job post.
                      </Table.Td>
                    </Table.Tr>
                  )}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          )}
        </Paper>
      </Container>
    </Box>
  );
}
