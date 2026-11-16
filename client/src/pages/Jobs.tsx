import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppShell,
  Group,
  Text,
  Button,
  Box,
  TextInput,
  Autocomplete,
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
  Menu,
} from "@mantine/core";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { JobListItem, CountryRow } from "../types/job";
import ClientSiteHeader from "../components/ClientSiteHeader";
import ClientSiteFooter from "../components/ClientSiteFooter";
import { getPaginationRange } from "../utils/pagination";
import "./Jobs.css";
// Added icons for location, salary & phone number from @tabler/icons-react
import { IconMapPin, IconCash, IconCalendar, IconFilter, IconX, IconBuilding, IconSearch, IconChevronDown, IconCheck, IconWorld, IconAlignJustified } from "@tabler/icons-react";
const PAGE_SIZE = 9;


type SearchScope = "all" | "titles" | "categories" | "skills";

const scopeLabels: Record<SearchScope, string> = {
  all: "All",
  titles: "Job Titles",
  categories: "Skill Categories",
  skills: "Skills",
};

const scopePlaceholders: Record<SearchScope, string> = {
  all: "Search by title, skill, or category...",
  titles: "Search by job title...",
  categories: "Search by skill category...",
  skills: "Search by skill...",
};

function cleanLocation(location?: string | null, company?: string | null) {
  if (!location) return "N/A";
  let result = location.replace(/^Branch \d+,\s*/i, "");
  if (company && result.toLowerCase().startsWith(company.toLowerCase() + ", ")) {
    result = result.slice(company.length + 2);
  }
  return result;
}
function Jobs() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawTargetJobId = searchParams.get("jobId") || searchParams.get("highlight");

  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [search, setSearch] = useState("");
  const [searchScope, setSearchScope] = useState<SearchScope>("all");
  // Initialize page from sessionStorage so going back from details returns to the exact pagination page
  const [page, setPage] = useState<number>(() => {
    try {
      const saved = sessionStorage.getItem("jobs_current_page");
      if (saved) {
        const p = parseInt(saved, 10);
        if (!isNaN(p) && p > 0) return p;
      }
    } catch {
      // ignore
    }
    return 1;
  });
  const [targetJobId, setTargetJobId] = useState<string | null>(rawTargetJobId);
  const [highlightedJobId, setHighlightedJobId] = useState<string | null>(rawTargetJobId);

  // Keep sessionStorage updated with the current page
  useEffect(() => {
    try {
      sessionStorage.setItem("jobs_current_page", String(page));
    } catch {
      // ignore
    }
  }, [page]);

  // Disable browser auto-scroll restoration on back/forward navigation
  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  // When returning or navigating normally without a fresh targetJobId, show from top of the page
  useEffect(() => {
    if (!rawTargetJobId) {
      window.scrollTo(0, 0);
    }
  }, [rawTargetJobId]);

  // When targetJobId is present in URL, process highlight and clean the URL in browser history
  // so that if user navigates to other links/processes and goes back, it won't highlight again.
  useEffect(() => {
    if (rawTargetJobId) {
      setTargetJobId(rawTargetJobId);
      setHighlightedJobId(rawTargetJobId);

      // Clean ?jobId and ?highlight from browser history in-place
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has("jobId") || url.searchParams.has("highlight")) {
          url.searchParams.delete("jobId");
          url.searchParams.delete("highlight");
          const cleanPath = url.pathname + (url.search ? url.search : "") + url.hash;
          window.history.replaceState(null, "", cleanPath);
        }
      } catch (err) {
        console.error("Failed to clean highlight params from URL:", err);
      }
    }
  }, [rawTargetJobId]);

  // Filter flyout state
  const [filterOpen, setFilterOpen] = useState(false);
  const [groupSearch, setGroupSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState<string | null>(
    () => searchParams.get("group") || null
  );

  useEffect(() => {
    const groupParam = searchParams.get("group");
    if (groupParam !== null) {
      setActiveGroup(groupParam || null);
    }
  }, [searchParams]);
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const filterBoxRef = useRef<HTMLDivElement>(null);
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

  // Company filter state
  const [companyFilterOpen, setCompanyFilterOpen] = useState(false);
  const [companySearch, setCompanySearch] = useState("");
  const [activeCompany, setActiveCompany] = useState<string | null>(null);
  const companyCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCompanyMouseEnter = () => {
    if (companyCloseTimeoutRef.current) {
      clearTimeout(companyCloseTimeoutRef.current);
      companyCloseTimeoutRef.current = null;
    }
  };

  const handleCompanyMouseLeave = () => {
    if (companyCloseTimeoutRef.current) {
      clearTimeout(companyCloseTimeoutRef.current);
    }
    companyCloseTimeoutRef.current = setTimeout(() => {
      setCompanyFilterOpen(false);
    }, 150);
  };

  // Country filter state (activeCountry holds the country CODE, e.g. "JP")
  const [countryFilterOpen, setCountryFilterOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [activeCountry, setActiveCountry] = useState<string | null>(null);
  const countryCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCountryMouseEnter = () => {
    if (countryCloseTimeoutRef.current) {
      clearTimeout(countryCloseTimeoutRef.current);
      countryCloseTimeoutRef.current = null;
    }
  };

  const handleCountryMouseLeave = () => {
    if (countryCloseTimeoutRef.current) {
      clearTimeout(countryCloseTimeoutRef.current);
    }
    countryCloseTimeoutRef.current = setTimeout(() => {
      setCountryFilterOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (filterCloseTimeoutRef.current) clearTimeout(filterCloseTimeoutRef.current);
      if (companyCloseTimeoutRef.current) clearTimeout(companyCloseTimeoutRef.current);
      if (countryCloseTimeoutRef.current) clearTimeout(countryCloseTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    // Assuming the API is running as per user's original code
    fetch("http://localhost:5000/api/jobs")
      .then((response) => response.json())
      .then((data: JobListItem[]) => setJobs(data))
      .catch((error) => console.log(error));
  }, []);

  // Country list, used to turn a job's country code into a country name
  useEffect(() => {
    fetch("http://localhost:5000/api/jobs/countries")
      .then((response) => response.json())
      .then((data: CountryRow[]) => setCountries(data))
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

  // Job groups filtered by search box inside the Job Groups dropdown
  const filteredGroupOptions = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups.filter((g) => {
      const gLower = g.toLowerCase().trim();
      return gLower.startsWith(q) || gLower.split(/\s+/).some((w) => w.startsWith(q));
    });
  }, [allGroups, groupSearch]);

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
    return allCompanies.filter((c) => {
      const cLower = c.toLowerCase().trim();
      return cLower.startsWith(q) || cLower.split(/\s+/).some((w) => w.startsWith(q));
    });
  }, [allCompanies, companySearch]);

  // Only the countries that at least one job actually uses, as { code, name }, A -> Z
  const allCountries = useMemo(() => {
    const usedCodes = new Set<string>();
    jobs.forEach((job) => {
      if (job.countryCode) usedCodes.add(job.countryCode);
    });
    return Array.from(usedCodes)
      .map((code) => ({
        code,
        name: countries.find((c) => c.code === code)?.name ?? code,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [jobs, countries]);

  // Countries filtered by the search box inside the dropdown
  const filteredCountryOptions = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return allCountries;
    return allCountries.filter((c) => {
      const nLower = c.name.toLowerCase().trim();
      return nLower.startsWith(q) || nLower.split(/\s+/).some((w) => w.startsWith(q));
    });
  }, [allCountries, countrySearch]);

  const activeCountryName = useMemo(() => {
    if (!activeCountry) return null;
    return countries.find((c) => c.code === activeCountry)?.name ?? activeCountry;
  }, [activeCountry, countries]);

  const handleSelectGroup = (group: string) => {
    setActiveGroup(group === activeGroup ? null : group);
    setFilterOpen(false);
    setGroupSearch("");
    setHoveredGroup(null);
    setPage(1);
  };

  const handleSelectCompany = (company: string) => {
    setActiveCompany(company);
    setCompanyFilterOpen(false);
    setCompanySearch("");
    setPage(1);
  };

  const handleSelectCountry = (code: string) => {
    setActiveCountry(code);
    setCountryFilterOpen(false);
    setCountrySearch("");
    setPage(1);
  };

  const clearCompanyFilter = () => {
    setActiveCompany(null);
    setCompanySearch("");
    setPage(1);
  };

  const clearCountryFilter = () => {
    setActiveCountry(null);
    setCountrySearch("");
    setPage(1);
  };

  const clearGroupFilter = () => {
    setActiveGroup(null);
    setPage(1);
  };

  const clearFilters = () => {
    setActiveGroup(null);
    setActiveCompany(null);
    setActiveCountry(null);
    setSearchScope("all");
    setPage(1);
  };

  // Autocomplete options filtered by the chosen search scope
  const autocompleteData = useMemo(() => {
    const categorySet = new Set<string>();
    const skillSet = new Set<string>();
    const titleSet = new Set<string>();

    jobs.forEach((job) => {
      if (job.title && job.title.trim()) {
        titleSet.add(job.title.trim());
      }
      (job.skillCategories || []).forEach((c) => {
        if (c && c.trim()) categorySet.add(c.trim());
      });
      (job.skills || []).forEach((s) => {
        if (s && s.trim()) skillSet.add(s.trim());
      });
    });

    const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b));
    const skills = Array.from(skillSet).sort((a, b) => a.localeCompare(b));
    const titles = Array.from(titleSet).sort((a, b) => a.localeCompare(b));

    if (searchScope === "titles") {
      return titles;
    }
    if (searchScope === "categories") {
      return categories;
    }
    if (searchScope === "skills") {
      return skills;
    }

    // For "all", group them with unique values across groups
    const groups: { group: string; items: string[] }[] = [];
    const used = new Set<string>();

    const uniqueCats = categories.filter((c) => !used.has(c.toLowerCase()));
    uniqueCats.forEach((c) => used.add(c.toLowerCase()));
    if (uniqueCats.length > 0) {
      groups.push({ group: "Skill Categories", items: uniqueCats });
    }

    const uniqueSkills = skills.filter((s) => !used.has(s.toLowerCase()));
    uniqueSkills.forEach((s) => used.add(s.toLowerCase()));
    if (uniqueSkills.length > 0) {
      groups.push({ group: "Skills", items: uniqueSkills });
    }

    const uniqueTitles = titles.filter((t) => !used.has(t.toLowerCase()));
    uniqueTitles.forEach((t) => used.add(t.toLowerCase()));
    if (uniqueTitles.length > 0) {
      groups.push({ group: "Job Titles", items: uniqueTitles });
    }

    return groups;
  }, [jobs, searchScope]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = jobs.filter((job) => {
      const matchesGroup = !activeGroup || job.jobGroup === activeGroup;
      const matchesCompany = !activeCompany || job.company === activeCompany;
      const matchesCountry = !activeCountry || job.countryCode === activeCountry;
      if (!matchesGroup || !matchesCompany || !matchesCountry) return false;

      if (!q) return true;

      const title = (job.title ?? "").toLowerCase();
      const categories = (job.skillCategories ?? []).map((c) => c.toLowerCase());
      const skills = (job.skills ?? []).map((s) => s.toLowerCase());

      const checkMatch = (term: string) => {
        if (searchScope === "titles") {
          return title.includes(term);
        }
        if (searchScope === "categories") {
          return categories.some((c) => c.includes(term));
        }
        if (searchScope === "skills") {
          return skills.some((s) => s.includes(term));
        }
        // "all"
        return (
          title.includes(term) ||
          categories.some((c) => c.includes(term)) ||
          skills.some((s) => s.includes(term))
        );
      };

      // 1. Direct match
      if (checkMatch(q)) return true;

      // 2. Tokenized search
      const tokens = q.split(/\s+/).filter(Boolean);
      if (tokens.length > 1) {
        const allTokensMatch = tokens.every((token) => checkMatch(token));
        if (allTokensMatch) return true;
      }

      return false;
    });

    // Sort by startDate latest first (same as server + Home page)
    return filtered.sort((a, b) => {
      const timeA = a.startDate ? new Date(a.startDate).getTime() : 0;
      const timeB = b.startDate ? new Date(b.startDate).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (createdB !== createdA) return createdB - createdA;
      return Number(b.id) - Number(a.id);
    });
  }, [jobs, search, activeGroup, activeCompany, activeCountry, searchScope]);

  const typeColors: Record<string, string> = {
    "Full-time": "green",
    "Part-time": "blue",
    "Contract": "orange",
    "Internship": "grape",
    "Freelance": "teal",
  }

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const pageNumbers = useMemo(() => getPaginationRange(page, totalPages), [page, totalPages]);
  const pagedJobs = filteredJobs.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  // Handle auto-pagination to the page containing targetJobId
  useEffect(() => {
    if (!targetJobId || jobs.length === 0) return;

    // Check if target job is in filteredJobs
    const indexInFiltered = filteredJobs.findIndex((j) => String(j.id) === String(targetJobId));

    if (indexInFiltered === -1) {
      // If target job exists in overall list but is hidden by active search/filters, clear filters
      const existsInJobs = jobs.some((j) => String(j.id) === String(targetJobId));
      if (existsInJobs) {
        setSearch("");
        setActiveGroup(null);
        setActiveCompany(null);
        setActiveCountry(null);
      }
      return;
    }

    // Target job found in filteredJobs - compute its pagination page ("no matter what paginations")
    const targetPage = Math.floor(indexInFiltered / PAGE_SIZE) + 1;
    if (page !== targetPage) {
      setPage(targetPage);
    }
  }, [targetJobId, jobs, filteredJobs, page]);

  // Smoothly scroll to the target job card once it is rendered on the current page,
  // highlight it for a second, and then finish the highlight process.
  useEffect(() => {
    if (!highlightedJobId || pagedJobs.length === 0) return;

    const isOnCurrentPage = pagedJobs.some((j) => String(j.id) === String(highlightedJobId));
    if (isOnCurrentPage) {
      const scrollTimer = setTimeout(() => {
        const cardElement = document.getElementById(`job-card-${highlightedJobId}`);
        if (cardElement) {
          cardElement.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 150);

      const fadeTimer = setTimeout(() => {
        setHighlightedJobId(null);
        setTargetJobId(null);
      }, 2000);

      return () => {
        clearTimeout(scrollTimer);
        clearTimeout(fadeTimer);
      };
    }
  }, [highlightedJobId, pagedJobs]);

  return (
    <AppShell
      header={{ height: 60 }}
      footer={{ height: "auto" }}
      padding="md"
      style={{ minHeight: 'auto' }}
      styles={(theme) => ({
        root: {
          minHeight: 'auto',
        },
        main: {
          backgroundColor: theme.colors.gray[0],
        },
      })}
    >
      <ClientSiteHeader />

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
          py={32}
          mb={32}
        >
          <Container size="sm">
            <Stack align="center" gap="lg">
              <Badge
                className="badge-hero-green"
                size="xl"
                radius="sm"
                fz="md"
                style={{
                  backgroundColor: "#16A34A",
                  color: "#FFFFFF",
                  fontWeight: 700,
                }}
              >
                To work your dream jobs
              </Badge>

              {/*              <Title order={1} c="white" ta="center" size="h3" fw={900}>
                Find Your Dream Job Today
              </Title>*/}
              <Text c="gray.3" ta="center" size="md" maw={600}>
                Browse through thousands of high-quality job openings from top-tier companies, updated every hour.
              </Text>

              <Card shadow="xl" radius="lg" px="sm" py={6} w="100%" maw={700} withBorder mt="md">
                <Group wrap="nowrap" gap="xs">
                  <Autocomplete
                    placeholder={scopePlaceholders[searchScope]}
                    radius="md"
                    size="md"
                    flex={1}
                    variant="unstyled"
                    px="xs"
                    value={search}
                    onChange={(val) => {
                      setSearch(val);
                      setPage(1);
                    }}
                    data={autocompleteData}
                    limit={10}
                    maxDropdownHeight={280}
                    leftSection={<IconSearch size={18} style={{ color: "#16A34A" }} />}
                    rightSection={
                      search ? (
                        <ActionIcon
                          size="sm"
                          variant="subtle"
                          color="gray"
                          onClick={() => {
                            setSearch("");
                            setPage(1);
                          }}
                        >
                          <IconX size={14} />
                        </ActionIcon>
                      ) : null
                    }
                  />
                  <Divider orientation="vertical" />
                  <Menu shadow="md" width={180} position="bottom-end">
                    <Menu.Target>
                      <Button
                        variant="subtle"
                        size="sm"
                        px="xs"
                        className="search-scope-btn"
                        rightSection={<IconChevronDown size={14} className="search-scope-chevron" />}
                      >
                        {scopeLabels[searchScope]}
                      </Button>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item
                        onClick={() => {
                          setSearchScope("all");
                          setPage(1);
                        }}
                        rightSection={searchScope === "all" ? <IconCheck size={14} color="#16a34a" /> : null}
                      >
                        All
                      </Menu.Item>
                      <Menu.Item
                        onClick={() => {
                          setSearchScope("titles");
                          setPage(1);
                        }}
                        rightSection={searchScope === "titles" ? <IconCheck size={14} color="#16a34a" /> : null}
                      >
                        Job Titles
                      </Menu.Item>
                      <Menu.Item
                        onClick={() => {
                          setSearchScope("categories");
                          setPage(1);
                        }}
                        rightSection={searchScope === "categories" ? <IconCheck size={14} color="#16a34a" /> : null}
                      >
                        Skill Categories
                      </Menu.Item>
                      <Menu.Item
                        onClick={() => {
                          setSearchScope("skills");
                          setPage(1);
                        }}
                        rightSection={searchScope === "skills" ? <IconCheck size={14} color="#16a34a" /> : null}
                      >
                        Skills
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                  <Divider orientation="vertical" />
                  <ActionIcon
                    className="btn-search-action"
                    radius="md"
                    size={36}
                    variant="filled"
                    onClick={() => setPage(1)}
                    title="Search"
                    aria-label="Search"
                    style={{
                      backgroundColor: "#16A34A",
                      color: "#FFFFFF",
                    }}
                  >
                    <IconSearch size={18} style={{ color: "#FFFFFF" }} />
                  </ActionIcon>
                </Group>
              </Card>
            </Stack>
          </Container>
        </Box>

        <Container size="lg">
          {/* Filters & Info Row */}
          <Group justify="space-between" mb="md" align="flex-start" wrap="wrap">
            <Stack gap={4}>
              {/*<Title order={2} size="h3" className="text-heading-secondary">Featured Opportunities</Title>*/}
              <Text size="h3" className="text-dimmed">
                Showing{" "}
                <Text component="span" fw={700}>
                  {filteredJobs.length}
                </Text>{" "}
                active job postings
              </Text>
            </Stack>

            <Group gap="xs">
              {/* Job Groups filter */}
              <Popover
                opened={filterOpen}
                onChange={(o) => {
                  setFilterOpen(o);
                  if (!o) {
                    setGroupSearch("");
                    setHoveredGroup(null);
                  }
                }}
                position="bottom-end"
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
                returnFocus={false}
                middlewares={{ flip: false, shift: true }}
              >
                <Popover.Target>
                  <Button
                    variant={activeCompany ? "filled" : "default"}
                    className={activeCompany ? "btn-filter-active" : "btn-filter-default"}
                    leftSection={<IconBuilding size={16} />}
                    onClick={() => {
                      if (companyCloseTimeoutRef.current) {
                        clearTimeout(companyCloseTimeoutRef.current);
                        companyCloseTimeoutRef.current = null;
                      }
                      setCompanyFilterOpen((o) => !o);
                    }}
                    onMouseEnter={handleCompanyMouseEnter}
                    onMouseLeave={() => {
                      if (companyFilterOpen) {
                        handleCompanyMouseLeave();
                      }
                    }}
                  >
                    Company
                  </Button>
                </Popover.Target>

                <Popover.Dropdown
                  p="xs"
                  miw={240}
                  onMouseEnter={handleCompanyMouseEnter}
                  onMouseLeave={handleCompanyMouseLeave}
                >
                  <Stack gap={6}>
                    <TextInput
                      placeholder="Search companies..."
                      size="sm"
                      leftSection={<IconSearch size={14} />}
                      value={companySearch}
                      onChange={(e) => setCompanySearch(e.currentTarget.value)}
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

              {/* Country filter (only countries that at least one job uses) */}
              <Popover
                opened={countryFilterOpen}
                onChange={(o) => {
                  setCountryFilterOpen(o);
                  if (!o) setCountrySearch("");
                }}
                position="bottom-end"
                shadow="md"
                withArrow
                trapFocus={false}
                returnFocus={false}
                middlewares={{ flip: false, shift: true }}
              >
                <Popover.Target>
                  <Button
                    variant={activeCountry ? "filled" : "default"}
                    className={activeCountry ? "btn-filter-active" : "btn-filter-default"}
                    leftSection={<IconWorld size={16} />}
                    onClick={() => {
                      if (countryCloseTimeoutRef.current) {
                        clearTimeout(countryCloseTimeoutRef.current);
                        countryCloseTimeoutRef.current = null;
                      }
                      setCountryFilterOpen((o) => !o);
                    }}
                    onMouseEnter={handleCountryMouseEnter}
                    onMouseLeave={() => {
                      if (countryFilterOpen) {
                        handleCountryMouseLeave();
                      }
                    }}
                  >
                    Country
                  </Button>
                </Popover.Target>

                <Popover.Dropdown
                  p="xs"
                  miw={240}
                  onMouseEnter={handleCountryMouseEnter}
                  onMouseLeave={handleCountryMouseLeave}
                >
                  <Stack gap={6}>
                    <TextInput
                      placeholder="Search countries..."
                      size="sm"
                      leftSection={<IconSearch size={14} />}
                      value={countrySearch}
                      onChange={(e) => setCountrySearch(e.currentTarget.value)}
                    />

                    <ScrollArea.Autosize mah={260} type="auto">
                      <Stack gap={0}>
                        {filteredCountryOptions.length === 0 && (
                          <Text size="sm" c="dimmed" px="xs" py={6}>
                            No countries found.
                          </Text>
                        )}
                        {filteredCountryOptions.map((country) => (
                          <UnstyledButton
                            key={country.code}
                            onClick={() => handleSelectCountry(country.code)}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 6,
                              fontSize: "0.875rem",
                              fontWeight: 500,
                              backgroundColor:
                                activeCountry === country.code
                                  ? "var(--mantine-color-green-0)"
                                  : "transparent",
                              color:
                                activeCountry === country.code
                                  ? "var(--mantine-color-green-8)"
                                  : "#334155",
                            }}
                          >
                            {country.name}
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
          {(activeGroup || activeCompany || activeCountry || search.trim() || searchScope !== "all") && (
            <Group gap="xs" mb="lg">
              {search.trim() && (
                <Badge
                  className="badge-simple"
                  variant="outline"
                  leftSection={<IconSearch size={12} />}
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="gray"
                      radius="xl"
                      variant="transparent"
                      onClick={() => {
                        setSearch("");
                        setPage(1);
                      }}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  {scopeLabels[searchScope]}: "{search.trim()}"
                </Badge>
              )}
              {!search.trim() && searchScope !== "all" && (
                <Badge
                  className="badge-simple"
                  variant="outline"
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="gray"
                      radius="xl"
                      variant="transparent"
                      onClick={() => {
                        setSearchScope("all");
                        setPage(1);
                      }}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  Filter: {scopeLabels[searchScope]}
                </Badge>
              )}
              {activeGroup && (
                <Badge
                  className="badge-simple"
                  variant="outline"
                  h={30}
                  style={{ textTransform: "none" }}
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="gray"
                      radius="xl"
                      variant="transparent"
                      onClick={clearGroupFilter}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  {activeGroup}
                </Badge>
              )}
              {activeCompany && (
                <Badge
                  className="badge-simple"
                  variant="outline"
                  leftSection={<IconBuilding size={12} />}
                  h={30}
                  style={{ textTransform: "none" }}
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="gray"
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
              {activeCountry && (
                <Badge
                  className="badge-simple"
                  variant="outline"
                  leftSection={<IconWorld size={12} />}
                  h={30}
                  style={{ textTransform: "none" }}
                  rightSection={
                    <ActionIcon
                      size="xs"
                      color="gray"
                      radius="xl"
                      variant="transparent"
                      onClick={clearCountryFilter}
                    >
                      <IconX size={12} />
                    </ActionIcon>
                  }
                >
                  {activeCountryName}
                </Badge>
              )}
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => {
                  setSearch("");
                  clearFilters();
                }}
              >
                Clear all
              </Button>
            </Group>
          )}

          {/* Job Grid */}
          {pagedJobs.length > 0 ? (
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
              {pagedJobs.map((job) => {
                const isHighlighted = String(job.id) === String(highlightedJobId);

                return (
                  <Card
                    key={job.id}
                    id={`job-card-${job.id}`}
                    shadow={isHighlighted ? "md" : "sm"}
                    radius="md"
                    withBorder
                    className={`card-white ${isHighlighted ? "highlighted-job-card" : ""}`}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      height: "100%",
                      transition: 'transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease',
                      cursor: 'pointer',
                      borderColor: isHighlighted ? '#16a34a' : undefined,
                    }}
                    onClick={() => {
                      try {
                        sessionStorage.setItem("jobs_current_page", String(page));
                      } catch { }
                      navigate(`/jobs/${job.id}`);
                    }}
                    onMouseEnter={(e) => {
                      if (!isHighlighted) {
                        e.currentTarget.style.transform = 'translateY(-5px)';
                        e.currentTarget.style.boxShadow = 'var(--mantine-shadow-md)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isHighlighted) {
                        e.currentTarget.style.transform = 'none';
                      }
                    }}
                  >
                    <Box style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                      <Box mb="md">
                        <Group justify="space-between" align="flex-start" wrap="nowrap" mb="sm" gap="sm">
                          <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                            <Title order={3} size="h3" style={{ wordBreak: "break-word", overflowWrap: "break-word", lineHeight: 1.25 }}>
                              {job.title}
                            </Title>
                            <Text size="md" c="#16A34A" fw={700} style={{ wordBreak: "break-word" }}>
                              {job.company
                                ? job.company.charAt(0).toUpperCase() + job.company.slice(1).toLowerCase()
                                : "Company Name"}
                            </Text>
                          </Stack>

                          <Avatar
                            src={job.logo || undefined}
                            name={job.company || undefined}
                            color="initials"
                            allowedInitialsColors={["green"]}
                            alt={job.company || "Company Logo"}
                            radius="md"
                            size="lg"
                            style={{ flexShrink: 0 }}
                          >
                            {(job.company || "CO").slice(0, 2).toUpperCase()}
                          </Avatar>
                        </Group>

                        <Group>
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
                            {job.type
                              ? job.type.charAt(0).toUpperCase() + job.type.slice(1).toLowerCase()
                              : "Not specified"}
                          </Badge>
                        </Group>
                      </Box>

                      <Box style={{ marginTop: "auto" }}>
                        <Divider mb="md" variant="dashed" />

                        <Stack gap="xs" mb="lg">
                          <Group gap="xs" wrap="nowrap" style={{ overflow: "hidden", minWidth: 0 }}>
                            <IconMapPin size={16} color="#000000" style={{ flexShrink: 0 }} />
                            <Text
                              size="sm"
                              c="#000000"
                              truncate="end"
                              title={cleanLocation(job.location || undefined)}
                              style={{
                                color: "#000000",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                flex: 1,
                                minWidth: 0,
                              }}
                            >
                              {cleanLocation(job.location, job.company)}
                            </Text>
                          </Group>

                          <Group gap="xs" wrap="nowrap" style={{ overflow: "hidden", minWidth: 0 }}>
                            <IconWorld size={16} color="#000000" style={{ flexShrink: 0 }} />
                            <Text
                              size="sm"
                              c="#000000"
                              truncate="end"
                              title={job.countryName || undefined}
                              style={{
                                color: "#000000",
                                flex: 1,
                                minWidth: 0,
                              }}
                            >
                              {job.countryName ?? "N/A"}
                            </Text>
                          </Group>

                          <Group gap="xs">
                            <IconCash size={16} color="var(--mantine-color-dark-4)" />
                            {job.salaryType === "Negotiable" ? (
                              <Text size="sm" fw={600} className="text-heading-primary">
                                Negotiable
                              </Text>
                            ) : (
                              <>
                                <Text size="sm" fw={600} className="text-heading-primary">
                                  {job.salaryMin !== null && job.salaryMin !== undefined ? job.salaryMin.toLocaleString() : "N/A"} {job.currency || "MMK"} - {job.salaryMax !== null && job.salaryMax !== undefined ? job.salaryMax.toLocaleString() : "N/A"} {job.currency || "MMK"}
                                </Text>
                                {job.salaryType && (
                                  <Text size="xs" className="text-dimmed">
                                    ({job.salaryType})
                                  </Text>
                                )}
                              </>
                            )}
                          </Group>

                          <Group gap="xs">
                            <IconCalendar size={16} color="var(--mantine-color-dark-4)" />
                            <Text size="sm" fw={600} className="text-heading-primary">
                              {job.startDate && job.endDate
                                ? `${new Date(job.startDate).toLocaleDateString()} - ${new Date(job.endDate).toLocaleDateString()}`
                                : job.endDate
                                  ? `Deadline: ${new Date(job.endDate).toLocaleDateString()}`
                                  : "Duration not specified"}
                            </Text>
                          </Group>
                        </Stack>
                      </Box>
                    </Box>

                    <Button
                      fullWidth
                      className="btn-secondary"
                      mt="auto"
                      onClick={(e) => {
                        e.stopPropagation();
                        try {
                          sessionStorage.setItem("jobs_current_page", String(page));
                        } catch { }
                        navigate(`/jobs/${job.id}`);
                      }}
                    >
                      View Details
                    </Button>
                  </Card>
                );
              })}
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

      {/* Footer */}
      <ClientSiteFooter />
    </AppShell>
  );
}

export default Jobs;