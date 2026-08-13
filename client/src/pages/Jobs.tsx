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
// Added icons for location, salary & phone number from @tabler/icons-react
import { IconMapPin, IconCurrencyDollar } from "@tabler/icons-react";

const PAGE_SIZE = 9;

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

  // Derive filter chips dynamically from actual job data instead of a hardcoded list
  const FILTERS = useMemo(() => {
    const groups = new Set<string>();
    jobs.forEach((job) => {
      if (job.jobGroup) groups.add(job.jobGroup);
    });
    return ["All", ...Array.from(groups).sort()];
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const title = job.title ?? "";
      const matchesSearch = title
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      const matchesFilter =
        activeFilter === "All" || job.jobGroup === activeFilter;
      return matchesSearch && matchesFilter;
    });
  }, [jobs, search, activeFilter]);

// Pagination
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
      style={{ minHeight: 'auto'}}
      styles={(theme) => ({
        root: {
          minHeight: 'auto',
        },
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
          py={44}
          mb={32}
        >
          <Container size="sm">
            <Stack align="center" gap="lg">
              <Badge color="green.4" variant="filled" size="lg" radius="sm" fz="md">
                TRANSFORM YOUR CAREER
              </Badge>
              <Title order={1} c="white" ta="center" size="h3" fw={900}>
                Find Your Dream Job Today
              </Title>
              <Text c="gray.3" ta="center" size="md" maw={600}>
                Browse through thousands of high-quality job openings from top-tier companies, updated every hour.
              </Text>

              <Card shadow="xl" radius="lg" p={6} w="100%" maw={700} withBorder mt="md">
                <Group wrap="nowrap" gap="xs">
                  <TextInput
                    placeholder="Job title, keywords, or company..."
                    radius="md"
                    size="h3"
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
                  <Button color="green" radius="md" size="sm" px="lg">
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
              <Title order={2} size="h3" className="text-heading-secondary">Featured Opportunities</Title>
              <Text size="sm" className="text-dimmed">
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
                    setPage(1); // Reset to page 1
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
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
              {pagedJobs.map((job) => (
                <Card 
                  key={job.id} 
                  shadow="sm" 
                  radius="md" 
                  withBorder
                  className="card-white"
                  style={{
                    transition: 'transform 200ms ease, box-shadow 200ms ease',
                    cursor: 'pointer',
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
                        color={job.type === "Full-time" ? "red" : "yellow"}
                        variant="light"
                        radius="sm"
                    >
                        {job.type}
                    </Badge>
                    {/* Later will use this for uploaded time with backend */}
                    {/* <Text size="xs" c="dimmed" fw={500}>
                        2h ago
                    </Text> */}
                    </Group>

                    <Title order={3} size="h3" mb={4}>
                    {job.title}
                    </Title>

                    <Text size="sm" c="#16A34A" fw={700} mb="md">
                    {job.company}
                    </Text>

                    <Divider mb="md" variant="dashed" />

                    <Stack gap="xs" mb="xl">
                      <Group gap="xs">
                        <IconMapPin size={16} color="var(--mantine-color-dimmed)" />
                        <Text size="sm" className="text-body">
                          {job.location}
                        </Text>
                      </Group>

                      <Group gap="xs">
                        <IconCurrencyDollar size={16} color="var(--mantine-color-dark-4)" />
                        <Text size="sm" fw={600} className="text-heading-primary">
                          ${job.salaryMin?.toLocaleString() ?? "N/A"} - ${job.salaryMax?.toLocaleString() ?? "N/A"}
                        </Text>

                        <Text size="xs" className="text-dimmed">
                          {job.type === "Full-time" ? "/ year" : "/ hour"}
                        </Text>
                      </Group>
                    </Stack>

                  <Button 
                    fullWidth 
                    className="btn-primary"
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
                <Text c="dimmed" size="xl">Try adjusting your search or filters to find what you're looking for.</Text>
                <Button variant="subtle" color="green" onClick={() => {setSearch(""); setActiveFilter("All")}}>
                  Clear all filters
                </Button>
              </Stack>
            </Box>
          )}

          {/* Pagination */}
          <Box pt={60} pb={60}>
            <Center>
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
          </Box>
        </Container>
      </AppShell.Main>

    {/* Footer */}
    <AppShell.Footer pos="static" style={{height: "auto"}}>
      <Box
        bg="white"
        style={{
          borderTop: "1px solid var(--mantine-color-gray-2)",
          alignSelf: "start", // prevent stretching to fill grid row
        }}
      >
        <Container size="lg" py={60}>
        <Group justify="space-between" align="flex-start" wrap="wrap">
          <Stack gap="md" maw={400}>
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

          <Stack gap="md" align="center">
            <Text fw={700}>Support</Text>
            <Stack gap="xs" align="center">
              <Anchor component="button" size="sm" c="dimmed">Help Center</Anchor>
              <Anchor component="button" size="sm" c="dimmed">Terms of Service</Anchor>
              <Anchor component="button" size="sm" c="dimmed">Privacy Policy</Anchor>
              <Text size="xs" c="dimmed" mt="md" ta="center">© 2026 JobPortal Inc. All rights reserved.</Text>
            </Stack>
          </Stack>
        </Group>
      </Container>
      </Box>
    </AppShell.Footer>
    </AppShell>
  );
}

export default Jobs;