import { useEffect, useMemo, useState } from "react";

import {
  AppShell,
  Group,
  Text,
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
} from "@mantine/core";
import { useNavigate, useLocation } from "react-router-dom";
import type { JobListItem } from "../types/job";
import { IconMapPin, IconCurrencyDollar } from "@tabler/icons-react";

const PAGE_SIZE = 9;
const FILTERS = ["All", "Frontend", "Backend", "Full-stack"];

function AdminJobs() {
  const navigate = useNavigate();
  const location = useLocation();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [page, setPage] = useState(1);

  // Job id to highlight, passed in via navigate(..., { state: { highlightId } })
  const highlightId = (location.state as { highlightId?: number } | null)?.highlightId ?? null;

  const [activateHighlightId, setActiveHighlightId] = useState<number | null> (highlightId);
  
  useEffect (() => {
    if(!highlightId) return;

    setActiveHighlightId(highlightId);

    const timer = setTimeout(() => {
      setActiveHighlightId(null);
    }, 5000);

    return() => clearTimeout(timer);


  }, [highlightId]);
  
  useEffect(() => {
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

  // Once jobs are loaded, if a highlightId was passed in, jump to the page
  // that contains it (search/filter are at their defaults on first load,
  // so filteredJobs === jobs at this point).
  useEffect(() => {
    if (!highlightId || jobs.length === 0) return;
    const index = filteredJobs.findIndex((j) => j.id === highlightId);
    if (index === -1) return;
    const targetPage = Math.floor(index / PAGE_SIZE) + 1;
    setPage(targetPage);
  }, [highlightId, jobs, filteredJobs]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const pagedJobs = filteredJobs.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <AppShell header={{ height: 70 }} padding="md">
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Group>
              <Box component="span" className="badge-brand">
                J
              </Box>
              <Text fw={800} size="xl" style={{ letterSpacing: "-0.5px" }}>
                Admin · Jobs
              </Text>
            </Group>

            <Button
              size="sm"
              className="btn-primary"
              onClick={() => navigate("/admin/jobs/new")}
            >
              + Post New Job
            </Button>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main>
        <Container size="lg" py="xl">
          {/* Search + Filters Row */}
          <Group justify="space-between" mb="xl" wrap="wrap">
            <Stack gap={4}>
              <Title order={2} size="h3">
                Manage Job Postings
              </Title>
              <Text size="sm" c="dimmed">
                {filteredJobs.length} job postings
              </Text>
            </Stack>

            <Group gap="xs">
              <TextInput
                placeholder="Search jobs..."
                value={search}
                onChange={(e) => {
                  setSearch(e.currentTarget.value);
                  setPage(1);
                }}
              />
              {FILTERS.map((label) => (
                <Chip
                  key={label}
                  checked={activeFilter === label}
                  onChange={() => {
                    setActiveFilter(label);
                    setPage(1);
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
              {pagedJobs.map((job) => {
                const isHighlighted = job.id === activateHighlightId;
                return (
                  <Card
                    key={job.id}
                    shadow="sm"
                    radius="md"
                    withBorder
                    className="card-white"
                    style={
                      isHighlighted
                        ? {
                            borderColor: "var(--mantine-color-green-6)",
                            borderWidth: 2,
                            boxShadow: "0 0 0 3px var(--mantine-color-green-2)",
                          }
                        : undefined
                    }
                  >
                    <Group justify="space-between" mb="xs">
                      <Badge
                        color={job.type === "Full-time" ? "red" : "yellow"}
                        variant="light"
                        radius="sm"
                      >
                        {job.type}
                      </Badge>
                      {isHighlighted && (
                        <Badge color="green" variant="filled" radius="sm">
                          New
                        </Badge>
                      )}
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
                        <Text size="sm">{job.location}</Text>
                      </Group>

                      <Group gap="xs">
                        <IconCurrencyDollar
                          size={16}
                          color="var(--mantine-color-dark-4)"
                        />
                        <Text size="sm" fw={600}>
                          ${job.salaryMin?.toLocaleString() ?? "N/A"} - $
                          {job.salaryMax?.toLocaleString() ?? "N/A"}
                        </Text>
                      </Group>
                    </Stack>

                    <Button
                      fullWidth
                      variant="light"
                      color="blue"
                      onClick={() => navigate(`/admin/jobs/${job.id}/edit`)}
                    >
                      Edit
                    </Button>
                  </Card>
                );
              })}
            </SimpleGrid>
          ) : (
            <Box py={100}>
              <Stack align="center" gap="sm">
                <Text size="xl" fw={700}>
                  No jobs found
                </Text>
              </Stack>
            </Box>
          )}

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
    </AppShell>
  );
}

export default AdminJobs;