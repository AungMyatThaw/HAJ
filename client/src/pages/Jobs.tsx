import { useEffect, useMemo, useState } from "react";
import {
  AppShell,
  Group,
  Text,
  Anchor,
  Button,
  Box,
  TextInput,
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
  Paper,
  UnstyledButton,
  Popover,
  Avatar,
  ScrollArea,
} from "@mantine/core";
import { useNavigate } from "react-router-dom";
import type { JobListItem } from "../types/job";
// Added icons for location, salary & phone number from @tabler/icons-react
import { IconMapPin, IconCurrencyDollar, IconFilter, IconX, IconBuilding, IconSearch } from "@tabler/icons-react";

const PAGE_SIZE = 9;

function Jobs() {
  const navigate = useNavigate();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Filter flyout state
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  // Company filter state
  const [companyFilterOpen, setCompanyFilterOpen] = useState(false);
  const [companySearch, setCompanySearch] = useState("");
  const [activeCompany, setActiveCompany] = useState<string | null>(null);

  useEffect(() => {
    // Assuming the API is running as per user's original code
    fetch("http://localhost:5000/api/jobs")
      .then((response) => response.json())
      .then((data: JobListItem[]) => setJobs(data))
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

  // Unique company names, A -> Z
  const allCompanies = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((job) => {
      if (job.company) set.add(job.company);

    });


    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [jobs]);

  // Companies filtered by the search box inside the dropdown
  const filteredCompanyOptions = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    if (!q) return allCompanies;
    return allCompanies.filter((c) => c.toLowerCase().includes(q));
  }, [allCompanies, companySearch]);

  const activeFilterCount =
    (activeGroup ? 1 : 0) + (activeCategory ? 1 : 0) + (activeCompany ? 1 : 0);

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

  const handleSelectCompany = (company: string) => {
    setActiveCompany(company);
    setCompanyFilterOpen(false);
    setCompanySearch("");
    setPage(1);
  };

  const clearCompanyFilter = () => {
    setActiveCompany(null);
    setCompanySearch("");
    setPage(1);
  };

  const clearFilters = () => {
    setActiveGroup(null);
    setActiveCategory(null);
    setActiveCompany(null);
    setPage(1);
  };

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const title = job.title ?? "";
      const matchesSearch = title
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      const matchesGroup = !activeGroup || job.jobGroup === activeGroup;
      const matchesCategory =
        !activeCategory || (job.skillCategories ?? []).includes(activeCategory);
      const matchesCompany = !activeCompany || job.company === activeCompany;
      return matchesSearch && matchesGroup && matchesCategory && matchesCompany;
    });
  }, [jobs, search, activeGroup, activeCategory, activeCompany]);

  const typeColors: Record <string, string> = {
    "Full-time": "green",
    "Part-time": "blue",
    "Contract": "orange",
    "Internship": "grape",
    "permanent": "teal",
  }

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
                onClick={() => navigate("/home")}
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
                Ads
              </Anchor>
              <Anchor
                component="button"
                size="sm"
                underline="never"
                className="nav-link"
              >
                Jobs
              </Anchor>
              <Anchor
                component="button"
                size="sm"
                underline="never"
                className="nav-link"
              >
                Contact 
              </Anchor>
            </Group>

            <Group gap="md">
              <Button
                size="sm"
                className="btn-primary" display={"none"}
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
                    placeholder="Search by job posts title"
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
          <Group justify="space-between" mb="md" align="flex-start" wrap="wrap">
            <Stack gap={4}>
              <Title order={2} size="h3" className="text-heading-secondary">Featured Opportunities</Title>
              <Text size="sm" className="text-dimmed">
                Showing {filteredJobs.length} active job postings
              </Text>
            </Stack>

            <Group gap="xs" mr="25%">
              {/* Company filter */}
              <Popover
                opened={companyFilterOpen}
                onChange={(o) => {
                  setCompanyFilterOpen(o);
                  if (!o) setCompanySearch("");
                }}
                position="bottom-end"
                shadow="md"
                withArrow
                trapFocus={false}
              >
                <Popover.Target>
                  <Button
                    variant={activeCompany ? "filled" : "light"}
                    color="green"
                    leftSection={<IconBuilding size={16} />}
                    rightSection={
                      activeCompany ? (
                        <Badge size="xs" circle color="white" c="green" variant="filled">
                          1
                        </Badge>
                      ) : null
                    }
                    onClick={() => setCompanyFilterOpen((o) => !o)}
                  >
                    Company
                  </Button>
                </Popover.Target>

                <Popover.Dropdown p="xs" miw={240}>
                  <Stack gap={6}>
                    <TextInput
                      placeholder="Search companies..."
                      size="sm"
                      leftSection={<IconSearch size={14} />}
                      value={companySearch}
                      onChange={(e) => setCompanySearch(e.currentTarget.value)}
                      autoFocus
                    />

                    <ScrollArea.Autosize mah={260} type="auto">
                      <Stack gap={0}>
                        {filteredCompanyOptions.length === 0 && (
                          <Text size="sm" c="dimmed" px="xs" py={6}>
                            No companies found.
                          </Text>
                        )}
                        {filteredCompanyOptions.map((company) => (
                          <UnstyledButton
                            key={company}
                            onClick={() => handleSelectCompany(company)}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 6,
                              fontSize: "0.875rem",
                              fontWeight: 500,
                              backgroundColor:
                                activeCompany === company
                                  ? "var(--mantine-color-green-0)"
                                  : "transparent",
                              color:
                                activeCompany === company
                                  ? "var(--mantine-color-green-8)"
                                  : "#334155",
                            }}
                          >
                            {company}
                          </UnstyledButton>
                        ))}
                      </Stack>
                    </ScrollArea.Autosize>
                  </Stack>
                </Popover.Dropdown>
              </Popover>

              {/* Job Group / Skill Category filter */}
              <Popover
                opened={filterOpen}
                onChange={setFilterOpen}
                position="bottom-end"
                shadow="md"
                withArrow
                trapFocus={false}
              >
                <Popover.Target>
                  <Button
                    variant={(activeGroup || activeCategory) ? "filled" : "light"}
                    color="green"
                    leftSection={<IconFilter size={16} />}
                    rightSection={
                      (activeGroup ? 1 : 0) + (activeCategory ? 1 : 0) > 0 ? (
                        <Badge size="xs" circle color="white" c="green" variant="filled">
                          {(activeGroup ? 1 : 0) + (activeCategory ? 1 : 0)}
                        </Badge>
                      ) : null
                    }
                    onClick={() => setFilterOpen((o) => !o)}
                  >
                    Filters
                  </Button>
                </Popover.Target>

                <Popover.Dropdown p={0} style={{ overflow: "visible" }}>
                  <Box style={{ position: "relative" }}>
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
                      <Paper
                        shadow="md"
                        withBorder
                        radius="sm"
                        p="xs"
                        onMouseEnter={() => setHoveredGroup(hoveredGroup)}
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
                    )}
                  </Box>
                </Popover.Dropdown>
              </Popover>
            </Group>
          </Group>

          {/* Applied filters chip row */}
          {(activeGroup || activeCategory || activeCompany) && (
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
              {activeCompany && (
                <Badge
                  color="green"
                  variant="outline"
                  leftSection={<IconBuilding size={12} />}
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="green"
                      radius="xl"
                      variant="transparent"
                      onClick={clearCompanyFilter}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  {activeCompany}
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
                    {/* <Avatar
                      src={job.logo || undefined}
                      alt={job.company ?? "Company"}
                      radius="md"
                      size="md"
                      color="blue"
                    >
                      {(job.company ?? "??").slice(0, 2).toUpperCase()}
                    </Avatar> */}
                    <Avatar
                      src={job.logo ? `/images/${job.logo}` : undefined}
                      alt="Company Logo"
                      radius="md"
                      size="lg"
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
                <Button variant="subtle" color="green" onClick={() => { setSearch(""); clearFilters(); }}>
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
      <AppShell.Footer pos="static" style={{ height: "auto" }}>
        <Box
          bg="white"
          style={{
            borderTop: "1px solid var(--mantine-color-gray-2)",
            alignSelf: "start",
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