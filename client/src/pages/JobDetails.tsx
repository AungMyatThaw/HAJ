import {
  Text,
  Title,
  Loader,
  Stack,
  Divider,
  Grid,
  Paper,
  Group,
  Badge,
  Button,
  Avatar,
  AppShell,
  Container,
  Box,
  Anchor,
  SimpleGrid,
  Modal,
  ActionIcon,
  Table,
} from "@mantine/core";

import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
// Added icons for location, salary & phone number from @tabler/icons-react
import { IconMapPin, IconCurrencyDollar, IconPhone, IconX, IconChevronLeft, IconChevronRight, IconArrowLeft, IconCheck } from "@tabler/icons-react";

// Import from types/job.ts
import { JobDetail } from "../types/job";
import "../components/RichTextarea.css";
import ClientSiteHeader from "../components/ClientSiteHeader";
import { getCurrentAdmin } from "../utils/auth";

export interface JobDetailsProps {
  isPreview?: boolean;
}

function JobDetails({ isPreview: isPreviewProp }: JobDetailsProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const admin = getCurrentAdmin();

  const previewState = location.state as {
    previewJob?: JobDetail;
    returnUrl?: string;
    isEdit?: boolean;
    jobId?: number | string;
    draftPayload?: any;
    editDraft?: any;
  } | null;

  const isPreview = Boolean(isPreviewProp || previewState?.previewJob);

  // Use JobDetail type in useState
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [publishing, setPublishing] = useState<boolean>(false);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (isPreview) {
      if (previewState?.previewJob) {
        setJob(previewState.previewJob);
        setLoading(false);
      } else {
        try {
          const cached = sessionStorage.getItem("job_preview_data");
          if (cached) {
            setJob(JSON.parse(cached));
          }
        } catch {}
        setLoading(false);
      }
      return;
    }

    if (!id) return;

    fetch(`http://localhost:5000/api/jobs/${id}`)
      .then((res) => res.json())
      .then((data: JobDetail) => {
        setJob(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id, isPreview]);

  const handleBackToEdit = () => {
    const defaultUrl = previewState?.isEdit
      ? `/admin/jobs/${previewState.jobId}/edit`
      : "/admin/jobs/new";
    const returnUrl = previewState?.returnUrl || defaultUrl;
    navigate(returnUrl, {
      state: {
        draft: previewState?.editDraft || previewState?.draftPayload,
        fromPreview: true,
      },
    });
  };

  const handleConfirmPublish = async () => {
    if (!previewState?.draftPayload) {
      handleBackToEdit();
      return;
    }

    setPublishing(true);
    try {
      if (previewState.isEdit && previewState.jobId) {
        const res = await fetch(`http://localhost:5000/api/jobs/${previewState.jobId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(previewState.draftPayload),
        });
        if (!res.ok) throw new Error("Save failed");
        try {
          sessionStorage.removeItem(`admin_job_edit_draft_${previewState.jobId}`);
          sessionStorage.removeItem("job_preview_data");
        } catch {}
        navigate("/dashboard", { state: { highlightId: Number(previewState.jobId) } });
      } else {
        const res = await fetch("http://localhost:5000/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(previewState.draftPayload),
        });
        if (!res.ok) throw new Error("Create failed");
        const createdJob = await res.json().catch(() => null);
        try {
          sessionStorage.removeItem("admin_job_create_draft");
          sessionStorage.removeItem("job_preview_data");
        } catch {}
        navigate("/dashboard", { state: { highlightId: createdJob?.id } });
      }
    } catch (err) {
      console.error(err);
      alert("Failed to publish job. Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  if (loading)
    return (
      <Container size="lg" py={100}>
        <Loader size="xl" />
      </Container>
    );

  if (!job)
    return (
      <Container size="lg" py={100}>
        <Text size="xl" fw={700}>
          {isPreview ? "No preview data available" : "Job not found"}
        </Text>
        <Button mt="md" color="green" onClick={() => (isPreview ? handleBackToEdit() : navigate("/"))}>
          {isPreview ? "Back to Edit" : "Back to Jobs"}
        </Button>
      </Container>
    );

  const companyName = job.company ?? "Unknown Company";

  return (
    <AppShell
      header={{ height: 60 }}
      footer={{ height: "auto" }}
      padding="md"
    >
      <ClientSiteHeader
        showJobGroups={false}
        showBackButton={false}
        rightAction={
          !admin && (
            <Button
              size="sm"
              color="green"
              className="btn-primary"
              radius="md"
              disabled={isPreview}
              title={isPreview ? "Disabled in preview mode" : undefined}
              onClick={() => !isPreview && navigate(`/jobs/${id}/apply`)}
            >
              {isPreview ? "Apply Now (Preview)" : "Apply Now"}
            </Button>
          )
        }
      />

      {/* --- PREVIEW BANNER --- */}
      {isPreview && (
        <Paper
          bg="#15803d"
          c="white"
          py="xs"
          px="md"
          radius={0}
          shadow="sm"
          style={{
            position: "sticky",
            top: 60,
            zIndex: 100,
            borderBottom: "1px solid #166534",
          }}
        >
          <Container size="lg">
            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <Group gap="xs">
                <Badge color="white" c="#15803d" variant="filled" size="md">
                  PREVIEW MODE
                </Badge>
                <Text size="sm" fw={500} c="white">
                  This is a live preview of how this job post will look to applicants.
                </Text>
              </Group>
              <Group gap="xs">
                <Button
                  variant="white"
                  color="dark"
                  size="xs"
                  leftSection={<IconArrowLeft size={14} />}
                  onClick={handleBackToEdit}
                >
                  Back to Edit
                </Button>
                <Button
                  variant="filled"
                  color="gray.0"
                  c="#15803d"
                  size="xs"
                  fw={700}
                  leftSection={<IconCheck size={14} />}
                  loading={publishing}
                  onClick={handleConfirmPublish}
                >
                  {previewState?.isEdit ? "Confirm & Save Changes" : "Confirm & Add Job Post"}
                </Button>
              </Group>
            </Group>
          </Container>
        </Paper>
      )}

      {/* --- MAIN CONTENT --- */}
      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          <Group justify="flex-end" mb="md">
            <Anchor
              component="button"
              size="sm"
              c="#16A34A"
              fw={600}
              onClick={() => {
                if (isPreview) {
                  handleBackToEdit();
                } else if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate("/");
                }
              }}
            >
              {isPreview ? "← Back to Edit" : "← Back to Jobs"}
            </Anchor>
          </Group>

          {/* Header row: job info Paper + separate About Company Paper */}
          <Grid align="stretch" gap="md">
            {/* Job title / location / salary */}
            <Grid.Col span={{ base: 12, md: 8 }}>
              <Paper shadow="sm" radius="md" withBorder className="card-paper" h="100%">
                <Title order={1}>{job.title}</Title>

                <Stack gap="xs" mt="md">
                  <Group gap="xs">
                    <IconMapPin size={16} color="#000000" />
                    <Text size="sm" c="black" style={{ color: "#000000" }}>
                      {job.location?.replace(/^Branch \d+,\s*/i, "") || "N/A"}
                    </Text>
                  </Group>

                  <Group gap="xs">
                    <IconCurrencyDollar size={16} color="#000000" />
                    {job.salaryType === "Negotiable" ? (
                      <Text size="sm" fw={600} c="black" style={{ color: "#000000" }}>
                        Negotiable
                      </Text>
                    ) : (
                      <>
                        <Text size="sm" fw={600} c="black" style={{ color: "#000000" }}>
                          ${job.salaryMin?.toLocaleString() ?? "N/A"} - ${job.salaryMax?.toLocaleString() ?? "N/A"}
                        </Text>
                        {job.salaryType && (
                          <Text size="xs" c="black" style={{ color: "#000000" }}>
                            ({job.salaryType})
                          </Text>
                        )}
                      </>
                    )}
                  </Group>
                </Stack>
              </Paper>
            </Grid.Col>

            {/* About Company - now its own Paper, outside the job info Paper */}
            <Grid.Col span={{ base: 12, md: 4 }}>
              <Paper shadow="sm" radius="md" withBorder className="card-paper" h="100%">
                <Title order={3}>About Company</Title>
                <Divider my="sm" />

                <Group gap="sm" mb="md" wrap="nowrap">
                  <Avatar
                    src={
                      job.logo
                        ? job.logo.startsWith("http")
                          ? job.logo
                          : `http://localhost:5000${job.logo}`
                        : undefined
                    }
                    alt={companyName}
                    radius="md"
                    size="lg"
                    color="blue"
                  >
                    {companyName.slice(0, 2).toUpperCase()}
                  </Avatar>

                  <div>
                    <Text fw={600} size="md" c="black" style={{ color: "#000000" }}>
                      {companyName}
                    </Text>

                    {job.companyPhone && (
                      <Group gap={4} wrap="nowrap">
                        <IconPhone size={14} color="#000000" />
                        <Text size="xs" c="black" style={{ color: "#000000" }}>
                          {job.companyPhone}
                        </Text>
                      </Group>
                    )}
                  </div>
                </Group>

                <Text size="sm" style={{ color: "#3d3d3dff" }}>
                  Post duration:{" "}
                  {job.startDate
                    ? new Date(job.startDate).toLocaleDateString()
                    : job.createdAt
                    ? new Date(job.createdAt).toLocaleDateString()
                    : "N/A"}{" "}
                  ~{" "}
                  {job.endDate
                    ? new Date(job.endDate).toLocaleDateString()
                    : "N/A"}
                </Text>
              </Paper>
            </Grid.Col>
          </Grid>

          <Stack gap="xl" mt="xl">
            <Paper p="xl" radius="md" withBorder bg="white">
              <Title order={3} mb="sm">Job Description</Title>
              {job.description ? (
                <Box
                  className="rich-content-display"
                  c="black"
                  style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#000000" }}
                  dangerouslySetInnerHTML={{ __html: job.description }}
                />
              ) : (
                <Text c="dimmed" fs="italic">
                  No description provided for this position
                </Text>
              )}
            </Paper>

            {job.requirements && (
              <Paper p="xl" radius="md" withBorder bg="white">
                <Title order={3} mb="sm">Job Requirements</Title>
                <Box
                  className="rich-content-display"
                  c="black"
                  style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#000000" }}
                  dangerouslySetInnerHTML={{ __html: job.requirements }}
                />
              </Paper>
            )}

            {job.properties && job.properties.length > 0 && (
              job.properties.map((prop) => (
                <Paper key={prop.id} p="xl" radius="md" withBorder bg="white">
                  <Title order={3} mb="sm">{prop.jobPropertyKey}</Title>
                  <Box
                    c="black"
                    className="rich-content-display"
                    style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, color: "#000000" }}
                    dangerouslySetInnerHTML={{ __html: prop.body }}
                  />
                </Paper>
              ))
            )}
          </Stack>

          {job.skillsByCategory && job.skillsByCategory.length > 0 && (
            <Paper p="xl" radius="md" withBorder bg="white" mt="xl">
              <Title order={3} mb="sm">Required Skills</Title>
              <Table striped style={{ color: "#000000" }}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th style={{ color: "#000000" }}>Category</Table.Th>
                    <Table.Th style={{ color: "#000000" }}>Required</Table.Th>
                    <Table.Th style={{ color: "#000000" }}>Preferred</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {job.skillsByCategory.map((row) => (
                    <Table.Tr key={row.category}>
                      <Table.Td fw={600} style={{ color: "#000000" }}>{row.category}</Table.Td>
                      <Table.Td style={{ color: "#000000" }}>
                        {row.required.length > 0 ? row.required.join(", ") : "—"}
                      </Table.Td>
                      <Table.Td style={{ color: "#000000" }}>
                        {row.preferred.length > 0 ? row.preferred.join(", ") : "—"}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Paper>
          )}

          {job.images && job.images.length > 0 && (
            <Paper shadow="sm" radius="md" withBorder p="md" mt="xl">
                            {(() => {
                const imgs = job.images;
                const count = imgs.length;

                const renderImg = (img: string, index: number, height: number, span?: number, overlay?: number) => (
                  <Box
                    key={img}
                    style={{
                      position: "relative",
                      cursor: "pointer",
                      borderRadius: 8,
                      overflow: "hidden",
                      height,
                      gridColumn: `span ${span || 1}`,
                    }}
                    onClick={() => setLightboxIndex(index)}
                  >
                    <img
                      src={`http://localhost:5000${img}`}
                      alt={`Photo ${index + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                    {overlay && overlay > 0 && (
                      <Box
                        style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(0,0,0,0.55)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "white",
                          fontWeight: 700,
                          fontSize: 18,
                        }}
                      >
                        +{overlay}
                      </Box>
                    )}
                  </Box>
                );

                if (count === 1) {
                  return renderImg(imgs[0], 0, 400);
                }

                if (count === 2) {
                  return (
                    <SimpleGrid cols={2} spacing="sm">
                      {imgs.map((img, i) => renderImg(img, i, 300))}
                    </SimpleGrid>
                  );
                }

                if (count === 3) {
                  return (
                    <SimpleGrid cols={3} spacing="sm">
                      {imgs.map((img, i) => renderImg(img, i, 260))}
                    </SimpleGrid>
                  );
                }

                if (count === 4) {
                  return (
                    <SimpleGrid cols={2} spacing="sm">
                      {imgs.map((img, i) => renderImg(img, i, 220))}
                    </SimpleGrid>
                  );
                }

                // 5+: main photo + 4 tiles, last tile gets "+N" overlay if more remain
                const visibleRest = imgs.slice(1, 5);
                const extraCount = count - 5;

                return (
                  <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                    {renderImg(imgs[0], 0, 175, 2)}
                    {visibleRest.map((img, i) =>
                      renderImg(img, i + 1, 175, undefined, i === visibleRest.length - 1 ? extraCount : undefined)
                    )}
                  </SimpleGrid>
                );
              })()}
            </Paper>
          
          )}

          {lightboxIndex !== null && job.images && (
            <Box
              style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0,0,0,0.9)",
                zIndex: 1000,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              onClick={() => setLightboxIndex(null)}
            >
              {/* CLOSE BUTTON */}
              <ActionIcon
                variant="subtle"
                color="gray.0"
                size="xl"
                style={{
                  position: "absolute",
                  top: 20,
                  right: 20,
                  zIndex: 2,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(null);
                }}
              >
                <IconX size={28} />
              </ActionIcon>

              {/* LEFT ARROW */}
              <ActionIcon
                variant="subtle"
                color="gray.0"
                size="xl"
                style={{
                  position: "absolute",
                  left: 20,
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 2,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev !== null
                      ? (prev - 1 + job.images.length) % job.images.length
                      : prev
                  );
                }}
              >
                <IconChevronLeft size={32} />
              </ActionIcon>

              {/* RIGHT ARROW */}
              <ActionIcon
                variant="subtle"
                color="gray.0"
                size="xl"
                style={{
                  position: "absolute",
                  right: 20,
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 2,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((prev) =>
                    prev !== null
                      ? (prev + 1) % job.images.length
                      : prev
                  );
                }}
              >
                <IconChevronRight size={32} />
              </ActionIcon>

              {/* MAIN IMAGE */}
              <img
                src={`http://localhost:5000${job.images[lightboxIndex]}`}
                alt={`Photo ${lightboxIndex + 1}`}
                style={{
                  maxWidth: "85%",
                  maxHeight: "85%",
                  objectFit: "contain",
                }}
                onClick={(e) => e.stopPropagation()}
              />

              {/* IMAGE COUNTER */}
              <Text
                style={{
                  position: "absolute",
                  bottom: 20,
                  color: "white",
                }}
                size="sm"
              >
                {lightboxIndex + 1} / {job.images.length}
              </Text>
            </Box>
          )}
        </Container>
      </AppShell.Main>

      {/* Footer */}
      <AppShell.Footer pos="static">
        <Box bg="white" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
          <Container size="lg" py={60}>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={50}>
              <Stack gap="md">
                <Group>
                  <Box
                    component="span"
                    style={{
                      backgroundColor: "#16A34A",
                      color: "white",
                      padding: "4px 8px",
                      borderRadius: "4px",
                      fontWeight: 800,
                    }}
                  >
                    J
                  </Box>
                  <Text fw={800} size="lg">JobPortal</Text>
                </Group>
                <Text size="sm" c="dimmed" lh={1.6}>
                  The world's leading job board for developers and creative professionals. 
                  Connecting talent with opportunity since 2024.
                </Text>
              </Stack>

              <Stack gap="md" align="center">
                <Text fw={700}>Support</Text>
                <Stack gap="xs" align="center">
                  <Anchor component="button" size="sm" c="dimmed">Help Center</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Terms of Service</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Privacy Policy</Anchor>
                  <Text size="xs" c="dimmed" mt="md" ta="center">© 2026 JobPortal Inc. All rights reserved.</Text>
                </Stack>
              </Stack>
            </SimpleGrid>
          </Container>
        </Box>
      </AppShell.Footer>
    </AppShell>
  );
}

export default JobDetails;