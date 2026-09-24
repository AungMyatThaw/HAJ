import {
  Card,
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
import { useParams, useNavigate } from "react-router-dom";
// Added icons for location, salary & phone number from @tabler/icons-react
import { IconMapPin, IconCurrencyDollar, IconPhone, IconX, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";

// Import from types/job.ts
import { JobDetail } from "../types/job";
import ClientSiteHeader from "../components/ClientSiteHeader";
import { getCurrentAdmin } from "../utils/auth";

function JobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const admin = getCurrentAdmin();

  // Use JobDetail type in useState
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);


  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!id) return;

    fetch(`http://localhost:5000/api/jobs/${id}`)
      .then((res) => res.json())
      .then((data: JobDetail) => {
        setJob(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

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
          Job not found
        </Text>
        <Button mt="md" color="green" onClick={() => navigate("/")}>
          Back to Jobs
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
      <ClientSiteHeader />

      {/* --- MAIN CONTENT --- */}
      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          <Anchor
            component="button"
            size="sm"
            c="#16A34A"
            fw={600}
            mb="md"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/");
              }
            }}
          >
            ← Back to Jobs
          </Anchor>

          {/* Header Card */}
          <Paper shadow="sm" radius="md" withBorder className="card-paper">
            <Group justify="space-between">
           
              {/* Removed avatar */}
              <div>
                <Title order={1}>{job.title}</Title>
                <Text c="dimmed">{companyName}</Text>
              </div>


              {!admin && (
                <Button size="sm" color="green" radius="md" onClick={() => navigate(`/jobs/${id}/apply`)}>
                  Apply Now
                </Button>
              )}
            </Group>

            <Stack gap="xs" mt="md">
              <Group gap="xs">
                <IconMapPin size={16} color="var(--mantine-color-dimmed)" />
                <Text size="sm" c="dimmed">
                  {job.location}
                </Text>
              </Group>

              <Group gap="xs">
                <IconCurrencyDollar size={16} color="var(--mantine-color-dark-4)" />
                {job.salaryType === "Negotiable" ? (
                  <Text size="sm" fw={600} c="dark">
                    Negotiable
                  </Text>
                ) : (
                  <>
                    <Text size="sm" fw={600} c="dark">
                      ${job.salaryMin?.toLocaleString() ?? "N/A"} - ${job.salaryMax?.toLocaleString() ?? "N/A"}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {job.type === "Full-time" ? "/ year" : "/ hour"}
                    </Text>
                  </>
                )}
              </Group>
            </Stack>

          </Paper>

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
                    {renderImg(imgs[0], 0, 300, 2)}
                    {visibleRest.map((img, i) =>
                      renderImg(img, i + 1, 145, undefined, i === visibleRest.length - 1 ? extraCount : undefined)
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

     

          {/* Grid Layout */}
          <Grid mt="xl">
            {/* Main content */}
            <Grid.Col span={{ base: 12, md: 8 }}>
              <Stack gap="xl">
                {/* 1. Job Description */}
                <Paper p="xl" radius="md" withBorder bg="white">
                  <Title order={2} mb="sm">Job Description</Title>
                  {job.description ? (
                    <Text c="dimmed" style={{whiteSpace: "pre-line"}}>
                      {job.description}
                    </Text>
                  ) : (
                    <Text c="dimmed" fs="italic">
                      No description provided for this position
                    </Text>
                  )
                }

                </Paper>

                {/* 2. Required Skills — grouped by category, Required / Preferred columns */}
                {job.skillsByCategory && job.skillsByCategory.length > 0 && (
                  <Paper p="xl" radius="md" withBorder bg="white">
                    <Title order={2} mb="sm">Required Skills</Title>
                    <Table striped>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Category</Table.Th>
                          <Table.Th>Required</Table.Th>
                          <Table.Th>Preferred</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {job.skillsByCategory.map((row) => (
                          <Table.Tr key={row.category}>
                            <Table.Td fw={600}>{row.category}</Table.Td>
                            <Table.Td>
                              {row.required.length > 0 ? row.required.join(", ") : "—"}
                            </Table.Td>
                            <Table.Td>
                              {row.preferred.length > 0 ? row.preferred.join(", ") : "—"}
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Paper>
                )}

                {/* 3. Job Properties */}
                {job.properties && job.properties.length > 0 && (
                  <Stack gap="md">
                    {job.properties.map((prop) => (
                      <Card key={prop.id} shadow="xs" padding="md" radius="md" withBorder bg="white">
                        <Title order={4}>{prop.jobPropertyKey}</Title>
                        <Text mt="xs" c="dimmed">
                          {prop.body}
                        </Text>
                      </Card>
                    ))}
                  </Stack>
                )}
              </Stack>
            </Grid.Col>
            
            
            {/* Sidebar */}
            <Grid.Col span={{ base: 12, md: 4 }}>
              <Card shadow="sm" radius="md" withBorder bg="white">
                <Title order={3}>About Company</Title>
                <Divider my="md" />

                {/* Company Logo & Name */}
                <Group gap="sm" mb="md">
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
                    <Text fw={600} size="md">
                      {companyName}
                    </Text>

                    {job.companyPhone && (
                      <Group gap={4} wrap="nowrap">
                        <IconPhone size={14} color="var(--mantine-color-dimmed)" />
                        <Text size="xs" c="dimmed">
                          {job.companyPhone}
                        </Text>
                      </Group>
                    )}
                  </div>
                </Group>

                {/* Post Duration */}
                <Text size="sm" c="dimmed">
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
              </Card>
            </Grid.Col>
          </Grid>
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