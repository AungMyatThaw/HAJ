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

// 1. Import central types from types/job.ts
import { JobDetail } from "../types/job";

function JobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // 2. Use JobDetail type in useState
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

  return (
    <AppShell
      header={{ height: 70 }}
      footer={{ height: "auto" }}
      padding="md"
    >
      {/* --- HEADER --- */}
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            {/* Logo / Brand */}
            <Group
              style={{ cursor: "pointer" }}
              onClick={() => navigate("/")}
            >
              <Box
                component="span"
                style={{
                  backgroundColor: "var(--mantine-color-green-filled)",
                  color: "white",
                  padding: "4px 8px",
                  borderRadius: "4px",
                  fontWeight: 800,
                  fontSize: "1.2rem",
                }}
              >
                J
              </Box>
              <Text fw={800} size="xl" style={{ letterSpacing: "-0.5px" }}>
                JobPortal
              </Text>
            </Group>

            {/* Navigation Links */}
            <Group gap="xl" visibleFrom="sm">
              <Anchor component="button" size="sm" fw={500} c="dimmed" onClick={() => navigate("/")}>
                Home
              </Anchor>
              <Anchor component="button" size="sm" fw={500} c="dimmed">
                About
              </Anchor>
              <Anchor component="button" size="sm" fw={500} c="dimmed">
                Companies
              </Anchor>
            </Group>

            {/* Action Buttons */}
            <Group gap="md">
              <Button variant="subtle" color="gray" size="sm" fw={600}>
                Log In
              </Button>
              <Button variant="filled" color="green" size="sm" radius="md">
                Post a Job
              </Button>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      {/* --- MAIN CONTENT --- */}
      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          {/* Header Card */}
          <Paper shadow="sm" p="xl" radius="md" withBorder bg="white">
            <Group justify="space-between">
              <Group>
                <Avatar size="60" color="green" radius="md">
                  {job.company ? job.company[0] : "C"}
                </Avatar>

                <div>
                  <Title order={1}>{job.title}</Title>
                  <Text c="dimmed">{job.company ?? "Unknown Company"}</Text>
                </div>
              </Group>

              <Button size="md" color="green" radius="md">
                Apply Now
              </Button>
            </Group>

            <Group mt="lg">
              <Badge variant="light" color="gray" size="lg">
                📍 {job.location ?? "N/A"}
              </Badge>
              <Badge variant="light" color="green" size="lg">
                💰 ${job.salary_min?.toLocaleString() ?? 0} - ${job.salary_max?.toLocaleString() ?? 0}
              </Badge>
              <Badge variant="light" color="blue" size="lg">
                {job.type ?? "Full Time"}
              </Badge>
            </Group>
          </Paper>

          {/* Grid Layout */}
          <Grid mt="xl">
            {/* Main content */}
            <Grid.Col span={{ base: 12, md: 8 }}>
              <Stack gap="xl">
                {/* 1. Job Description */}
                <Paper p="xl" radius="md" withBorder bg="white">
                  <Title order={2}>Job Description</Title>
                  <Text mt="md" style={{ lineHeight: 1.6 }}>
                    {job.description ?? "No description provided."}
                  </Text>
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

                <Text fw={600}>{job.company ?? "Unknown Company"}</Text>
                <Text mt="sm" size="sm" c="dimmed">
                  Posted on {new Date(job.created_at).toLocaleDateString()}
                </Text>

                <Button variant="light" color="green" fullWidth mt="xl" radius="md">
                  View Company Profile
                </Button>
              </Card>
            </Grid.Col>
          </Grid>
        </Container>
      </AppShell.Main>

      {/* --- FOOTER --- */}
      <AppShell.Footer pos="static">
        <Box bg="white" style={{ borderTop: "1px solid var(--mantine-color-gray-2)" }}>
          <Container size="lg" py={60}>
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing={50}>
              <Stack gap="md">
                <Group>
                  <Box
                    component="span"
                    style={{
                      backgroundColor: "var(--mantine-color-green-filled)",
                      color: "white",
                      padding: "4px 8px",
                      borderRadius: "4px",
                      fontWeight: 800,
                    }}
                  >
                    J
                  </Box>
                  <Text fw={800} size="lg">
                    JobPortal
                  </Text>
                </Group>
                <Text size="sm" c="dimmed" lh={1.6}>
                  The world's leading job board for developers and creative professionals.
                  Connecting talent with opportunity since 2024.
                </Text>
              </Stack>

              <Stack gap="md">
                <Text fw={700}>Platform</Text>
                <Stack gap="xs">
                  <Anchor component="button" size="sm" c="dimmed" onClick={() => navigate("/")}>
                    Browse Jobs
                  </Anchor>
                  <Anchor component="button" size="sm" c="dimmed">
                    Companies
                  </Anchor>
                  <Anchor component="button" size="sm" c="dimmed">
                    Salaries
                  </Anchor>
                  <Anchor component="button" size="sm" c="dimmed">
                    Post a Job
                  </Anchor>
                </Stack>
              </Stack>

              <Stack gap="md">
                <Text fw={700}>Support</Text>
                <Stack gap="xs">
                  <Anchor component="button" size="sm" c="dimmed">
                    Help Center
                  </Anchor>
                  <Anchor component="button" size="sm" c="dimmed">
                    Terms of Service
                  </Anchor>
                  <Anchor component="button" size="sm" c="dimmed">
                    Privacy Policy
                  </Anchor>
                  <Text size="xs" c="dimmed" mt="md">
                    © 2026 JobPortal Inc. All rights reserved.
                  </Text>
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