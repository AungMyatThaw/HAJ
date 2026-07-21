import { useEffect, useMemo, useState } from "react";
import {
  AppShell,
  Group,
  Text,
  Anchor,
  Button,
  Box,
  TextInput,
  Chip,
  SimpleGrid,
  Center,
  Pagination,
  Stack,
  Title,
  Card,
  Container,
  Badge,
  Divider,
  ActionIcon,
  rem,
} from "@mantine/core";
import { useNavigate } from "react-router-dom";
import type { JobListItem } from "../types/job";

// Note: In a real project, you'd install @tabler/icons-react
// For this example, I'll use text-based icons or simple Mantine components
// to ensure it works without adding new dependencies.

const PAGE_SIZE = 9;
const FILTERS = ["All", "Frontend", "Backend", "Full-stack"];

function Jobs() {
  const navigate = useNavigate();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [page, setPage] = useState(1);

    useEffect(() => {
        // Assuming the API is running as per user's original code
        fetch("http://localhost:5000/api/jobs")
        .then((response) => response.json())
        .then((data: JobListItem[]) => setJobs(data))
        .catch((error) => console.log(error));
    }, []);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const title = job.title ?? "";
      const matchesSearch = title
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      const matchesFilter =
        activeFilter === "All" ||
        title.toLowerCase().includes(activeFilter.toLowerCase());
      return matchesSearch && matchesFilter;
    });
  }, [jobs, search, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const pagedJobs = filteredJobs.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <AppShell
      header={{ height: 70 }}
      footer={{ height: "auto" }}
      padding="md"
      styles={(theme) => ({
        main: {
          backgroundColor: theme.colors.gray[0],
        },
      })}
    >
      {/* Header */}
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Group>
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
            
            <Group gap="xl" visibleFrom="sm">
              <Anchor component="button" size="sm" fw={500} c="dimmed">Home</Anchor>
              <Anchor component="button" size="sm" fw={500} c="dimmed">About</Anchor>
              <Anchor component="button" size="sm" fw={500} c="dimmed">Companies</Anchor>
            </Group>

            <Group gap="md">
              <Button variant="subtle" color="gray" size="sm" fw={600}>Log In</Button>
              <Button variant="filled" color="green" size="sm" radius="md">Post a Job</Button>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main>
        {/* Hero Section */}
        <Box
          style={{
            position: "relative",
            borderRadius: "16px",
            overflow: "hidden",
            backgroundImage:
              "linear-gradient(rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0.6)), url(https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1600&q=80)",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
          py={80}
          mb={40}
        >
          <Container size="md">
            <Stack align="center" gap="lg">
              <Badge color="green.4" variant="filled" size="lg" radius="sm">
                TRANSFORM YOUR CAREER
              </Badge>
              <Title order={1} c="white" ta="center" size={rem(48)} fw={900}>
                Find Your Dream Job Today
              </Title>
              <Text c="gray.3" ta="center" size="lg" maw={600}>
                Browse through thousands of high-quality job openings from top-tier companies, updated every hour.
              </Text>

              <Card shadow="xl" radius="lg" p="sm" w="100%" maw={700} withBorder mt="md">
                <Group wrap="nowrap" gap="xs">
                  <TextInput
                    placeholder="Job title, keywords, or company..."
                    radius="md"
                    size="md"
                    flex={1}
                    variant="unstyled"
                    px="md"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.currentTarget.value);
                      setPage(1);
                    }}
                  />
                  <Divider orientation="vertical" />
                  <Button color="green" radius="md" size="md" px="xl">
                    Search
                  </Button>
                </Group>
              </Card>
            </Stack>
          </Container>
        </Box>

        <Container size="lg">
          {/* Filters & Info Row */}
          <Group justify="space-between" mb="xl">
            <Stack gap={4}>
              <Title order={2} size="h3">Featured Opportunities</Title>
              <Text size="sm" c="dimmed">
                Showing {filteredJobs.length} active job postings
              </Text>
            </Stack>

            <Group gap="xs">
              <Text size="sm" fw={600} mr="xs">Filter by:</Text>
              {FILTERS.map((label) => (
                <Chip
                  key={label}
                  checked={activeFilter === label}
                  onChange={() => {
                    setActiveFilter(label);
                    setPage(page === 1 ? 1 : 1); // Reset to page 1
                  }}
                  color="green"
                  variant="outline"
                  radius="md"
                >
                  {label}
                </Chip>
              ))}
            </Group>
          </Group>

          {/* Job Grid */}
          {pagedJobs.length > 0 ? (
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="xl">
              {pagedJobs.map((job) => (
                <Card 
                  key={job.id} 
                  shadow="sm" 
                  padding="xl" 
                  radius="lg" 
                  withBorder
                  style={{
                    transition: 'transform 200ms ease, box-shadow 200ms ease',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-5px)';
                    e.currentTarget.style.boxShadow = 'var(--mantine-shadow-md)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <Group justify="space-between" mb="xs">
                    <Badge
                        color={job.type === "Full-time" ? "red" : "blue"}
                        variant="light"
                        radius="sm"
                    >
                        {job.type}
                    </Badge>

                    <Text size="xs" c="dimmed" fw={500}>
                        2h ago
                    </Text>
                    </Group>

                    <Title order={3} size="h4" mb={4}>
                    {job.title}
                    </Title>

                    <Text size="sm" c="green" fw={700} mb="md">
                    {job.company}
                    </Text>

                    <Divider mb="md" variant="dashed" />

                    <Stack gap="xs" mb="xl">
                    <Group gap="xs">
                        <Text size="sm" c="dimmed">
                        📍 {job.location}
                        </Text>
                    </Group>

                    <Group gap="xs">
                        <Text size="sm" fw={600} c="dark">
                        💰 ${job.salary_min?.toLocaleString() ?? "N/A"} - ${job.salary_max?.toLocaleString() ?? "N/A"}
                        </Text>

                        <Text size="xs" c="dimmed">
                        {job.type === "Full-time" ? "/ year" : "/ hour"}
                        </Text>
                    </Group>
                    </Stack>

                  <Button 
                    fullWidth 
                    variant="light" 
                    color="green" 
                    radius="md"
                    onClick={() => navigate(`/jobs/${job.id}`)}
                  >
                    View Details
                  </Button>
                </Card>
              ))}
            </SimpleGrid>
          ) : (
            <Box py={100}>
              <Stack align="center" gap="sm">
                <Text size="xl" fw={700}>No jobs found</Text>
                <Text c="dimmed">Try adjusting your search or filters to find what you're looking for.</Text>
                <Button variant="subtle" color="green" onClick={() => {setSearch(""); setActiveFilter("All")}}>
                  Clear all filters
                </Button>
              </Stack>
            </Box>
          )}

          {/* Pagination */}
          <Center mt={60} mb="xl">
            <Pagination
              total={totalPages}
              value={page}
              onChange={setPage}
              color="green"
              radius="md"
              size="lg"
              withEdges
            />
          </Center>
        </Container>
      </AppShell.Main>

      {/* Footer */}
      <AppShell.Footer pos="static">
        <Box bg="white" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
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
                  <Text fw={800} size="lg">JobPortal</Text>
                </Group>
                <Text size="sm" c="dimmed" lh={1.6}>
                  The world's leading job board for developers and creative professionals. 
                  Connecting talent with opportunity since 2024.
                </Text>
              </Stack>

              <Stack gap="md">
                <Text fw={700}>Platform</Text>
                <Stack gap="xs">
                  <Anchor component="button" size="sm" c="dimmed">Browse Jobs</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Companies</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Salaries</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Post a Job</Anchor>
                </Stack>
              </Stack>

              <Stack gap="md">
                <Text fw={700}>Support</Text>
                <Stack gap="xs">
                  <Anchor component="button" size="sm" c="dimmed">Help Center</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Terms of Service</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Privacy Policy</Anchor>
                  <Text size="xs" c="dimmed" mt="md">© 2026 JobPortal Inc. All rights reserved.</Text>
                </Stack>
              </Stack>
            </SimpleGrid>
          </Container>
        </Box>
      </AppShell.Footer>
    </AppShell>
  );
}

export default Jobs;
