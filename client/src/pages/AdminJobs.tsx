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
  Popover,
  UnstyledButton,
  ActionIcon,
  Paper,
  Avatar
} from "@mantine/core";
import { useNavigate, useLocation } from "react-router-dom";
import type { JobListItem } from "../types/job";
import { IconMapPin, IconCurrencyDollar, IconFilter, IconX } from "@tabler/icons-react";

const PAGE_SIZE = 9;

function AdminJobs() {
  const navigate = useNavigate();
  const location = useLocation();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Filter flyout state
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  const highlightId = (location.state as { highlightId?: number } | null)?.highlightId ?? null;
  const [activeHighlightId, setActiveHighlightId] = useState<number | null>(highlightId);

  useEffect(() => {
    if(highlightId === null) return;

    setActiveHighlightId(highlightId);
    const timer = setTimeout (() => {
      setActiveHighlightId(null);

    }, 5000);
    return () => clearTimeout(timer);
    
  }, [highlightId]);

  useEffect(() => {
    const storedUser = sessionStorage.getItem("adminUser");
    const adminUser = storedUser ? JSON.parse(storedUser) : null;
    const isChief =
      adminUser?.role === "chief" ||
      adminUser?.username?.toLowerCase() === "chiefadmin" ||
      adminUser?.companyId === 0;
    const companyQuery = adminUser?.companyId ? `&companyId=${adminUser.companyId}` : "";
    const assignedQuery =
      !isChief && adminUser?.assignedJobGroups && adminUser.assignedJobGroups.length > 0
        ? `&assignedGroups=${adminUser.assignedJobGroups.join(",")}`
        : "";

    fetch(`http://localhost:5000/api/jobs?admin=true${companyQuery}${assignedQuery}`)
      .then((response) => response.json())
      .then((data: JobListItem[]) => {
        if (!isChief && adminUser?.assignedJobGroups && adminUser.assignedJobGroups.length > 0) {
          const allowed = new Set(adminUser.assignedJobGroups);
          setJobs(data.filter((j) => j.jobGroup && allowed.has(j.jobGroup)));
        } else {
          setJobs(data);
        }
      })
      .catch((error) => console.log(error));
  }, []);

  // Unique jobGroups, derived from actual job data
  const allGroups = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((job) => {
      if (job.jobGroup) set.add(job.jobGroup);
    });
    return Array.from(set).sort();
  }, [jobs]);

  // Map: jobGroup -> unique skillCategories actually used by jobs in that group
  const groupCategoryMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    jobs.forEach((job) => {
      if (!job.jobGroup) return;
      if (!map.has(job.jobGroup)) map.set(job.jobGroup, new Set());
      (job.skillCategories ?? []).forEach((cat) => map.get(job.jobGroup!)!.add(cat));
    });
    const result: Record<string, string[]> = {};
    map.forEach((set, group) => {
      result[group] = Array.from(set).sort();
    });
    return result;
  }, [jobs]);

  const activeFilterCount = (activeGroup ? 1 : 0) + (activeCategory ? 1 : 0);

  const handleSelectGroup = (group: string) => {
    setActiveGroup(group);
    setActiveCategory(null);
    setFilterOpen(false);
    setPage(1);
  };

  const handleSelectCategory = (group: string, category: string) => {
    setActiveGroup(group);
    setActiveCategory(category);
    setFilterOpen(false);
    setPage(1);
  };

  const clearFilters = () => {
    setActiveGroup(null);
    setActiveCategory(null);
    setPage(1);
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const title = (job.title ?? "").toLowerCase().trim();
      const matchesSearch =
        !q || title.startsWith(q) || title.split(/\s+/).some((w) => w.startsWith(q));
      const matchesGroup = !activeGroup || job.jobGroup === activeGroup;
      const matchesCategory =
        !activeCategory || (job.skillCategories ?? []).includes(activeCategory);
      return matchesSearch && matchesGroup && matchesCategory;
    });
  }, [jobs, search, activeGroup, activeCategory]);

  // Jump to the page containing a newly created job, on first load only.
  useEffect(() => {
    if (!highlightId || jobs.length === 0) return;
    const index = filteredJobs.findIndex((j) => j.id === highlightId);
    if (index === -1) return;
    const targetPage = Math.floor(index / PAGE_SIZE) + 1;
    setPage(targetPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId, jobs]);

    const typeColors: Record <string, string> = {
    "Full-time": "green",
    "Part-time": "blue",
    "Contract": "orange",
    "Internship": "grape",
    "permanent": "teal",
  }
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
          <Group mb="md" wrap="wrap">
            <Stack gap={4}>
              <Title order={2} size="h3">
                Manage Job Postings
              </Title>
              <Text size="sm" c="dimmed">
                {filteredJobs.length} job postings
              </Text>
            </Stack>

            <Group gap="xs"
              justify="center"
              style={{ flex: 1}}>
              <TextInput
                placeholder="Search jobs..."
                value={search}
                onChange={(e) => {
                  setSearch(e.currentTarget.value);
                  setPage(1);
                }}
              />

              <Popover
                opened={filterOpen}
                onChange={setFilterOpen}
                position="bottom-start"
                shadow="md"
                withArrow
                trapFocus={false}
              >
                <Popover.Target>
                  <Button
                    variant={activeFilterCount > 0 ? "filled" : "light"}
                    color="green"
                    leftSection={<IconFilter size={16} />}
                    rightSection={
                      activeFilterCount > 0 ? (
                        <Badge size="xs" circle color="white" c="green" variant="filled">
                          {activeFilterCount}
                        </Badge>
                      ) : null
                    }
                    onClick={() => setFilterOpen((o) => !o)}
                  >
                    Filters
                  </Button>
                </Popover.Target>

                <Popover.Dropdown p={0}  style={{ overflow: "visible" }}>
                  <Box style = {{ position: "relative" }}>
                    {/* Primary column: job groups */}
                    <Stack gap={0} miw={180} p="xs">
                      <Text size="xs" fw={700} c="dimmed" px="xs" pb={4} tt="uppercase">
                        Job Group
                      </Text>
                      {allGroups.length === 0 && (
                        <Text size="sm" c="dimmed" px="xs" py={4}>
                          No job groups yet.
                        </Text>
                      )}
                      {allGroups.map((group) => (
                        <UnstyledButton
                          key={group}
                          onMouseEnter={() => setHoveredGroup(group)}
                          onClick={() => handleSelectGroup(group)}
                          style={{
                            padding: "8px 10px",
                            borderRadius: 6,
                            fontSize: "0.875rem",
                            fontWeight: 500,
                            backgroundColor:
                              activeGroup === group || hoveredGroup === group
                                ? "var(--mantine-color-green-0)"
                                : "transparent",
                            color:
                              activeGroup === group
                                ? "var(--mantine-color-green-8)"
                                : "#334155",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          {group}
                          {(groupCategoryMap[group]?.length ?? 0) > 0 && (
                            <Text component="span" size="xs" c="dimmed">
                              ›
                            </Text>
                          )}
                        </UnstyledButton>
                      ))}
                    </Stack>

                    {/* Secondary column: skill categories for the hovered group */}
                    {hoveredGroup && (groupCategoryMap[hoveredGroup]?.length ?? 0) > 0 && (
                      <>
                        <Paper 
                        shadow="md" 
                        withBorder 
                        radius="sm"
                        p="xs"
                        onMouseEnter = {() => setHoveredGroup(hoveredGroup)}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: "100%",
                            marginLeft: 4,
                            minWidth: 220,
                            zIndex: 10,
                          }}
                          >
                          <Stack gap={0}>
                                                      <Text size="xs" fw={700} c="dimmed" px="xs" pb={4} tt="uppercase">
                            Skill Category
                          </Text>
                          {groupCategoryMap[hoveredGroup].map((cat) => (
                            <UnstyledButton
                              key={cat}
                              onClick={() => handleSelectCategory(hoveredGroup, cat)}
                              style={{
                                padding: "8px 10px",
                                borderRadius: 6,
                                fontSize: "0.875rem",
                                fontWeight: 500,
                                backgroundColor:
                                  activeGroup === hoveredGroup && activeCategory === cat
                                    ? "var(--mantine-color-green-0)"
                                    : "transparent",
                                color:
                                  activeGroup === hoveredGroup && activeCategory === cat
                                    ? "var(--mantine-color-green-8)"
                                    : "#334155",
                              }}
                            >
                              {cat}
                            </UnstyledButton>
                          ))}
                          </Stack>

                        </Paper>
                      </>
                    )}
                  </Box>
                </Popover.Dropdown>
              </Popover>
            </Group>
          </Group>

          {/* Applied filters chip row */}
          {(activeGroup || activeCategory) && (
            <Group gap="xs" mb="lg">
              {activeGroup && (
                <Badge
                  color="green"
                  variant="light"
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="green"
                      radius="xl"
                      variant="transparent"
                      onClick={clearFilters}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  {activeGroup}
                </Badge>
              )}
              {activeCategory && (
                <Badge
                  color="green"
                  variant="outline"
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="green"
                      radius="xl"
                      variant="transparent"
                      onClick={() => setActiveCategory(null)}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  {activeCategory}
                </Badge>
              )}
              <Button variant="subtle" color="gray" size="xs" onClick={clearFilters}>
                Clear all
              </Button>
            </Group>
          )}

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
                      color={typeColors[job.type ?? ""] ?? "gray"}
                      variant="light"
                      radius="sm"
                    >
                      {job.type || "Not specified"}
                    </Badge>
                    <Avatar
                      src={job.logo ?? undefined}
                      alt={job.company ?? "Company"}
                      radius="md"
                      size="md"
                      color="blue"
                    >
                      {(job.company ?? "??").slice(0, 2).toUpperCase()}
                    </Avatar>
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
           
              ))}
            </SimpleGrid>
          ) : ( 
            <Box py={100}>
              <Stack align="center" gap="sm">
                <Text size="xl" fw={700}>
                  No jobs found
                </Text>
                <Button variant="subtle" color="green" onClick={() => { setSearch(""); clearFilters(); }}>
                  Clear all filters
                </Button>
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