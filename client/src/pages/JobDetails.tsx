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
} from "@mantine/core";

import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
// Added icons for location, salary & phone number from @tabler/icons-react
import { IconMapPin, IconCurrencyDollar, IconPhone} from "@tabler/icons-react";

// Import from types/job.ts
import { JobDetail } from "../types/job";

function JobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Use JobDetail type in useState
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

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
      header={{ height: 70 }}
      footer={{ height: "auto" }}
      padding="md"
    >
      {/* Header */}
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Group>
              <Box component="span" className="badge-brand">
                J
              </Box>
              <Text fw={800} size="xl" style={{ letterSpacing: "-0.5px" }}>
                JobPortal
              </Text>
            </Group>
            
            <Group gap="xl" visibleFrom="sm">
              <Anchor 
                component="button" 
                size="sm" 
                underline="never"
                className="nav-link"
                onClick={() => navigate("/")}
              >
                Home
              </Anchor>
              <Anchor 
                component="button" 
                size="sm" 
                underline="never"
                className="nav-link"
              >
                About
              </Anchor>
              <Anchor 
                component="button" 
                size="sm" 
                underline="never"
                className="nav-link"
              >
                Companies
              </Anchor>
            </Group>

            <Group gap="md">
              <Button 
                size="sm" 
                className="btn-primary"
                onClick={() => navigate("/")}
              >
                Browse Jobs
              </Button>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      {/* --- MAIN CONTENT --- */}
      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          {/* Header Card */}
          <Paper shadow="sm" radius="md" withBorder className="card-paper">
            <Group justify="space-between">
           
              {/* Removed avatar */}
              <div>
                <Title order={1}>{job.title}</Title>
                <Text c="dimmed">{companyName}</Text>
              </div>


              <Button size="sm" color="green" radius="md" onClick ={() => navigate(`/jobs/${id}/apply`)}>
                Apply Now
              </Button>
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
                <Text size="sm" fw={600} c="dark">
                  ${job.salaryMin?.toLocaleString() ?? "N/A"} - ${job.salaryMax?.toLocaleString() ?? "N/A"}
                </Text>

                <Text size="xs" c="dimmed">
                  {job.type === "Full-time" ? "/ year" : "/ hour"}
                </Text>
              </Group>
            </Stack>
          </Paper>

          {/* Grid Layout */}
          <Grid mt="xl">
            {/* Main content */}
            <Grid.Col span={{ base: 12, md: 8 }}>
              <Stack gap="xl">
                {/* 1. Job Description */}
                <Paper p="xl" radius="md" withBorder bg="white">
                  <Title order={2}>Job Descriptions</Title>
                </Paper>

                {/* 2. Job Properties */}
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

                {/* Posted Date */}
                <Text size="sm" c="dimmed">
                  Posted on {job.createdAt ? new Date(job.createdAt).toLocaleDateString() : "N/A"}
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