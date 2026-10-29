import { useEffect, useMemo, useRef, useState } from "react";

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
  Avatar,
  ScrollArea,
} from "@mantine/core";
import { useNavigate, useLocation } from "react-router-dom";
import type { JobListItem } from "../types/job";
import { IconMapPin, IconCash, IconFilter, IconX, IconSearch, IconAlignJustified } from "@tabler/icons-react";
import { getPaginationRange } from "../utils/pagination";

const PAGE_SIZE = 9;

function AdminJobs() {
  const navigate = useNavigate();
  const location = useLocation();

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Filter state
  const [filterOpen, setFilterOpen] = useState(false);
  const [groupSearch, setGroupSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const filterCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleFilterMouseEnter = () => {
    if (filterCloseTimeoutRef.current) {
      clearTimeout(filterCloseTimeoutRef.current);
      filterCloseTimeoutRef.current = null;
    }
  };

  const handleFilterMouseLeave = () => {
    if (filterCloseTimeoutRef.current) {
      clearTimeout(filterCloseTimeoutRef.current);
    }
    filterCloseTimeoutRef.current = setTimeout(() => {
      setFilterOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (filterCloseTimeoutRef.current) clearTimeout(filterCloseTimeoutRef.current);
    };
  }, []);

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
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [jobs]);

  const filteredGroupOptions = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups.filter((g) => {
      const gLower = g.toLowerCase().trim();
      return gLower.startsWith(q) || gLower.split(/\s+/).some((w: string) => w.startsWith(q));
    });
  }, [allGroups, groupSearch]);

  const handleSelectGroup = (group: string) => {
    if (filterCloseTimeoutRef.current) {
      clearTimeout(filterCloseTimeoutRef.current);
      filterCloseTimeoutRef.current = null;
    }
    setActiveGroup(group === activeGroup ? null : group);
    setFilterOpen(false);
    setGroupSearch("");
    setPage(1);
  };

  const clearFilters = () => {
    setActiveGroup(null);
    setGroupSearch("");
    setPage(1);
  };

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const title = (job.title ?? "").toLowerCase().trim();
      const matchesSearch =
        !q || title.startsWith(q) || title.split(/\s+/).some((w: string) => w.startsWith(q));
      const matchesGroup = !activeGroup || job.jobGroup === activeGroup;
      return matchesSearch && matchesGroup;
    });
  }, [jobs, search, activeGroup]);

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
  const pageNumbers = useMemo(() => getPaginationRange(page, totalPages), [page, totalPages]);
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
                onChange={(o) => {
                  setFilterOpen(o);
                  if (!o) setGroupSearch("");
                }}
                position="bottom-start"
                shadow="md"
                withArrow
                trapFocus={false}
                returnFocus={false}
                middlewares={{ flip: false, shift: true }}
              >
                <Popover.Target>
                  <Button
                    variant={activeGroup ? "filled" : "default"}
                    className={activeGroup ? "btn-filter-active" : "btn-filter-default"}
                    leftSection={<IconAlignJustified size={16} />}
                    rightSection={
                      activeGroup ? (
                        <Badge size="xs" circle color="white" c="green" variant="filled">
                          1
                        </Badge>
                      ) : null
                    }
                    onClick={() => {
                      if (filterCloseTimeoutRef.current) {
                        clearTimeout(filterCloseTimeoutRef.current);
                        filterCloseTimeoutRef.current = null;
                      }
                      setFilterOpen((o) => !o);
                    }}
                    onMouseEnter={handleFilterMouseEnter}
                    onMouseLeave={() => {
                      if (filterOpen) {
                        handleFilterMouseLeave();
                      }
                    }}
                  >
                    Job Groups
                  </Button>
                </Popover.Target>

                <Popover.Dropdown
                  p="xs"
                  style={{ minWidth: 260 }}
                  onMouseEnter={handleFilterMouseEnter}
                  onMouseLeave={handleFilterMouseLeave}
                >
                  <Stack gap={6}>
                    <TextInput
                      placeholder="Search job groups..."
                      size="sm"
                      leftSection={<IconSearch size={14} />}
                      value={groupSearch}
                      onChange={(e) => setGroupSearch(e.currentTarget.value)}
                    />

                    <ScrollArea.Autosize mah={280} type="auto">
                      <Stack gap={2}>
                        {filteredGroupOptions.length === 0 && (
                          <Text size="sm" c="dimmed" px="xs" py={6}>
                            No job groups found.
                          </Text>
                        )}
                        {filteredGroupOptions.map((group) => (
                          <UnstyledButton
                            key={group}
                            onClick={() => handleSelectGroup(group)}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 6,
                              fontSize: "0.875rem",
                              fontWeight: 500,
                              backgroundColor:
                                activeGroup === group
                                  ? "var(--mantine-color-green-0)"
                                  : "transparent",
                              color:
                                activeGroup === group
                                  ? "var(--mantine-color-green-8)"
                                  : "#334155",
                              display: "block",
                              width: "100%",
                              textAlign: "left",
                              transition: "background-color 150ms ease, color 150ms ease",
                            }}
                          >
                            {group}
                          </UnstyledButton>
                        ))}
                      </Stack>
                    </ScrollArea.Autosize>
                  </Stack>
                </Popover.Dropdown>
              </Popover>
            </Group>
          </Group>

          {/* Applied filters chip row */}
          {activeGroup && (
            <Group gap="xs" mb="lg">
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
                      variant="outline"
                      className="badge-simple"
                      radius="sm"
                      style={{
                        backgroundColor: "#F1F5F9",
                        color: "#334155",
                        borderColor: "#E2E8F0",
                        textTransform: "none",
                        fontWeight: 500,
                        fontSize: "0.8125rem",
                        height: 26,
                        padding: "0 10px",
                      }}
                    >
                      {job.type || "Not specified"}
                    </Badge>
                    <Avatar
                      src={job.logo ?? undefined}
                      alt={job.company ?? "Company"}
                      radius="md"
                      size="md"
                      color="green"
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
                        <IconCash
                          size={16}
                          color="var(--mantine-color-dark-4)"
                        />
                        {job.salaryType === "Negotiable" ? (
                          <Text size="sm" fw={600}>
                            Negotiable
                          </Text>
                        ) : (
                          <Text size="sm" fw={600}>
                            {job.salaryMin !== null && job.salaryMin !== undefined ? job.salaryMin.toLocaleString() : "N/A"} {job.currency || "MMK"} -{" "}
                            {job.salaryMax !== null && job.salaryMax !== undefined ? job.salaryMax.toLocaleString() : "N/A"} {job.currency || "MMK"}{" "}
                            {job.salaryType && (
                              <span style={{ fontSize: "0.75rem", fontWeight: 400, color: "var(--mantine-color-dimmed)" }}>
                                ({job.salaryType})
                              </span>
                            )}
                          </Text>
                        )}
                      </Group>
                    </Stack>

                    <Button
                      fullWidth
                      variant="light"
                      color="green"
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

          {totalPages > 1 && (
            <Box pt={60} pb={60}>
              <Center>
                <Pagination.Root
                  total={totalPages}
                  value={page}
                  onChange={setPage}
                  color="green"
                  radius="md"
                  size="lg"
                >
                  <Group gap={6} justify="center">
                    <Pagination.Previous aria-label="Previous page" />
                    {pageNumbers.map((item, i) =>
                      item === "ellipsis" ? (
                        <Pagination.Dots key={`dots-${i}`} />
                      ) : (
                        <Pagination.Control
                          key={item}
                          value={item}
                          active={page === item}
                          onClick={() => setPage(item)}
                          aria-label={`Page ${item}`}
                        >
                          {item}
                        </Pagination.Control>
                      )
                    )}
                    <Pagination.Next aria-label="Next page" />
                  </Group>
                </Pagination.Root>
              </Center>
            </Box>
          )}
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}

export default AdminJobs;