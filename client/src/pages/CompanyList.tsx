import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ActionIcon,
  AppShell,
  Avatar,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Loader,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconSearch } from "@tabler/icons-react";
import ClientSiteHeader from "../components/ClientSiteHeader";
import ClientSiteFooter from "../components/ClientSiteFooter";

const API_HOST = "http://localhost:5000";

// 6, 12, 24 and 48 all fill complete rows in the 2-column and 3-column layouts
const PAGE_SIZE_OPTIONS = ["6", "12", "24", "48"];

function getPaginationRange(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", total];
  }
  if (current >= total - 3) {
    return [1, "ellipsis", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

interface CompanyListItem {
  id: number;
  name: string;
  logo: string | null;
}

// Only the field we need from the public jobs list
interface JobListEntry {
  company: string | null;
}

function logoUrl(logo: string | null): string | undefined {
  if (!logo) return undefined;
  return logo.startsWith("http") ? logo : `${API_HOST}${logo}`;
}

// Company names are matched without spaces at the ends and without capital letters
function companyKey(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

// "3 open jobs" badge, or a muted text when the company has none
function JobCountBadge({ count }: { count: number }) {
  if (count === 0) {
    return (
      <Text size="xs" c="dimmed">
        No open jobs
      </Text>
    );
  }
  return (
    <Badge variant="light" color="green" size="md" radius="xl">
      {count} open {count === 1 ? "job" : "jobs"}
    </Badge>
  );
}

export default function CompanyList() {
  const navigate = useNavigate();

  const [companies, setCompanies] = useState<CompanyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Open jobs per company name. null = not loaded yet (or the request failed).
  const [jobCounts, setJobCounts] = useState<Record<string, number> | null>(null);

  // ── Pagination state ──────────────────────────────────
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<string>(() => {
    try {
      return localStorage.getItem("jkt_companies_pageSize") || "12";
    } catch {
      return "12";
    }
  });
  const [goToInput, setGoToInput] = useState("");

  useEffect(() => {
    let isMounted = true;
    fetch(`${API_HOST}/api/company-display/public`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load companies.");
        const data: CompanyListItem[] = await res.json();
        if (isMounted) setCompanies(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (isMounted) setError(err instanceof Error ? err.message : "Something went wrong.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Count the open jobs of each company from the public jobs list
  // (the same jobs applicants can see). The count is optional: if this request
  // fails, the cards simply show no count.
  useEffect(() => {
    let isMounted = true;
    fetch(`${API_HOST}/api/jobs`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load jobs.");
        const jobs: JobListEntry[] = await res.json();
        const counts: Record<string, number> = {};
        for (const job of Array.isArray(jobs) ? jobs : []) {
          const key = companyKey(job.company);
          if (key) counts[key] = (counts[key] ?? 0) + 1;
        }
        if (isMounted) setJobCounts(counts);
      })
      .catch(() => {
        // keep jobCounts as null
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? companies.filter((c) => c.name.toLowerCase().includes(term)) : companies;
  }, [companies, search]);

  // ── Pagination numbers ────────────────────────────────
  const size = Number(pageSize) || 12;
  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  // If the list gets shorter (for example after a search), never stay past the last page
  const currentPage = Math.min(page, totalPages);
  const pageNumbers = getPaginationRange(currentPage, totalPages);

  const pagedCompanies = useMemo(
    () => filtered.slice((currentPage - 1) * size, currentPage * size),
    [filtered, currentPage, size]
  );

  // Back to the top of the list when the page changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [currentPage, size]);

  const handleGoToPage = () => {
    const n = Number(goToInput);
    if (n >= 1 && n <= totalPages) {
      setPage(n);
      setGoToInput("");
    }
  };

  return (
    <AppShell header={{ height: 60 }} footer={{ height: "auto" }} padding="md">
      <ClientSiteHeader />

      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          <Group justify="space-between" align="flex-end" mb="lg" wrap="wrap">
            <Stack gap={2}>
              <Title order={2}>Companies</Title>
              <Text size="sm" c="dimmed">
                Click a company to see its profile.
              </Text>
            </Stack>
            <TextInput
              placeholder="Search companies"
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
              leftSection={<IconSearch size={14} color="#94A3B8" />}
              radius="md"
              styles={{ root: { width: 260 } }}
            />
          </Group>

          {loading ? (
            <Group justify="center" py="xl">
              <Loader color="green" />
            </Group>
          ) : error ? (
            <Text c="red" ta="center" py="xl">
              {error}
            </Text>
          ) : filtered.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl">
              {companies.length === 0 ? "No companies yet." : "No companies match your search."}
            </Text>
          ) : (
            <>
              <SimpleGrid cols={{ base: 2, sm: 3, md: 2 }} spacing="md">
                {pagedCompanies.map((c) => (
                  <UnstyledButton
                    key={c.id}
                    onClick={() => navigate(`/companies/${c.id}`)}
                    aria-label={`View ${c.name}`}
                  >
                    <Paper withBorder radius="md" p="lg" bg="white" shadow="xs" style={{ height: "100%" }}>
                      <Stack align="center" gap="sm">
                        <Avatar src={logoUrl(c.logo)} alt={c.name} size={80} radius="md" color="green">
                          {c.name?.[0]?.toUpperCase() || "C"}
                        </Avatar>
                        <Text fw={600} size="sm" ta="center" lineClamp={2} mih={40}>
                          {c.name}
                        </Text>
                        {/* Fixed height, so cards don't jump when the counts arrive */}
                        <Box h={22} style={{ display: "flex", alignItems: "center" }}>
                          {jobCounts !== null && (
                            <JobCountBadge count={jobCounts[companyKey(c.name)] ?? 0} />
                          )}
                        </Box>
                      </Stack>
                    </Paper>
                  </UnstyledButton>
                ))}
              </SimpleGrid>

              {/* ── Pagination ─────────────────────────────── */}
              <Group justify="center" align="center" gap={32} mt={20} wrap="wrap">
                <Group gap={4} align="center">
                  <ActionIcon
                    variant="outline"
                    color="green"
                    size={36}
                    radius="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(Math.max(1, currentPage - 1))}
                    aria-label="Previous page"
                    style={{ borderColor: "#16A34A", color: "#16A34A", borderRadius: 4 }}
                  >
                    <IconChevronLeft size={18} />
                  </ActionIcon>

                  {pageNumbers.map((item, i) =>
                    item === "ellipsis" ? (
                      <Text key={`ellipsis-${i}`} size="sm" c="#1E293B" px={4}>
                        ...
                      </Text>
                    ) : (
                      <ActionIcon
                        key={item}
                        variant={currentPage === item ? "filled" : "outline"}
                        color="green"
                        size={36}
                        radius="sm"
                        onClick={() => setPage(item)}
                        aria-label={`Page ${item}`}
                        style={
                          currentPage === item
                            ? { backgroundColor: "#16A34A", color: "#FFFFFF", borderRadius: 4 }
                            : { color: "#1E293B", fontWeight: 600, borderColor: "#CBD5E1", borderRadius: 4 }
                        }
                      >
                        {item}
                      </ActionIcon>
                    )
                  )}

                  <ActionIcon
                    variant="outline"
                    color="green"
                    size={36}
                    radius="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                    aria-label="Next page"
                    style={{ borderColor: "#16A34A", color: "#16A34A", borderRadius: 4 }}
                  >
                    <IconChevronRight size={18} />
                  </ActionIcon>
                </Group>

                <Group gap={8} align="center">
                  <Text size="sm" c="#1E293B" fw={500}>
                    Page Items :
                  </Text>
                  <Select
                    data={PAGE_SIZE_OPTIONS}
                    value={pageSize}
                    onChange={(val) => {
                      if (!val) return;
                      setPageSize(val);
                      setPage(1);
                      try {
                        localStorage.setItem("jkt_companies_pageSize", val);
                      } catch {}
                    }}
                    allowDeselect={false}
                    size="sm"
                    radius="sm"
                    w={72}
                    rightSection={<IconChevronDown size={14} />}
                    styles={{
                      input: {
                        borderColor: "#CBD5E1",
                        backgroundColor: "#FFFFFF",
                        color: "#1E293B",
                        fontWeight: 600,
                        borderRadius: 4,
                      },
                    }}
                  />
                </Group>

                <Group gap={8} align="center">
                  <Text size="sm" c="#1E293B" fw={500}>
                    Go to :
                  </Text>
                  <TextInput
                    placeholder="e.g. 1"
                    value={goToInput}
                    onChange={(e) => setGoToInput(e.target.value.replace(/\D/g, ""))}
                    onKeyDown={(e) => e.key === "Enter" && handleGoToPage()}
                    size="sm"
                    radius="sm"
                    w={90}
                    styles={{
                      input: {
                        borderColor: "#CBD5E1",
                        backgroundColor: "#FFFFFF",
                        color: "#1E293B",
                        borderRadius: 4,
                      },
                    }}
                  />
                  <Button
                    size="sm"
                    radius="sm"
                    color="green"
                    variant="filled"
                    onClick={handleGoToPage}
                    disabled={!goToInput || Number(goToInput) < 1 || Number(goToInput) > totalPages}
                    style={{ borderRadius: 4 }}
                  >
                    Go
                  </Button>
                </Group>
              </Group>
            </>
          )}
        </Container>
      </AppShell.Main>

      <ClientSiteFooter />
    </AppShell>
  );
}