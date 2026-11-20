import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AppShell,
  Anchor,
  Avatar,
  Badge,
  Box,
  Button,
  Container,
  Group,
  Loader,
  Modal,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconLayoutDashboard,
  IconChevronLeft,
  IconChevronRight,
  IconExternalLink,
  IconMapPin,
  IconPhone,
  IconPhoto,
} from "@tabler/icons-react";
import { sanitizeRichText, richTextToPlain } from "../utils/sanitizeRichText";
import ClientSiteHeader from "../components/ClientSiteHeader";
import ClientSiteFooter from "../components/ClientSiteFooter";

const API_HOST = "http://localhost:5000";

interface PublicLocation {
  id: number;
  title: string;
  displayAddress: string;
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
}

interface PublicCompany {
  id: number;
  name: string;
  logo: string | null;
  companyPhone: string | null;
  description: string;
  locations: PublicLocation[];
  images: string[];
}

export default function PublicCompanyProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as {
    fromJobDetails?: boolean;
    jobId?: string | number;
    fromCompaniesList?: boolean;
  } | null;

  // Each entry point gets its own shortcut back to where the user came from.
  // Direct links / other pages show none of them.
  const sourceJobId = navState?.fromJobDetails ? navState.jobId : undefined;
  const showBackToCompanies = navState?.fromCompaniesList === true;
  // "View public page" on admin Company Display opens this page in a new tab,
  // so a query flag is used instead of router state to detect that flow.
  const showAdminReturn = new URLSearchParams(location.search).get("from") === "company-display";

  const [company, setCompany] = useState<PublicCompany | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setNotFound(false);
    setError(null);

    fetch(`${API_HOST}/api/company-display/public/${id}`)
      .then(async (res) => {
        if (res.status === 404) {
          if (isMounted) setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error("Failed to load this company.");
        const data: PublicCompany = await res.json();
        if (isMounted) setCompany(data);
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
  }, [id]);

  const backButton = showBackToCompanies ? (
    <Button
      variant="subtle"
      color="green"
      leftSection={<IconArrowLeft size={16} />}
      onClick={() => navigate("/companies")}
      mb="md"
    >
      All companies
    </Button>
  ) : null;

  const backToJobButton = sourceJobId !== undefined ? (
    <Button
      variant="subtle"
      color="green"
      leftSection={<IconArrowLeft size={16} />}
      onClick={() => navigate(`/jobs/${sourceJobId}`)}
      mb="md"
    >
      Back to Job Detail
    </Button>
  ) : null;

  const adminReturnButton = showAdminReturn ? (
    <Button
      variant="outline"
      color="green"
      leftSection={<IconLayoutDashboard size={16} />}
      onClick={() => navigate("/dashboard")}
      mb="md"
    >
      Return to Admin Dashboard
    </Button>
  ) : null;

  let content;

  if (loading) {
    content = (
      <Group justify="center" py="xl">
        <Loader color="green" />
      </Group>
    );
  } else if (notFound || !company) {
    content = (
      <Stack align="center" py="xl" gap="sm">
        <Text c={error ? "red" : "dimmed"}>{error ?? "Company not found."}</Text>
        <Button color="green" onClick={() => navigate("/companies")}>
          Back to companies
        </Button>
      </Stack>
    );
  } else {
    const logo = company.logo
      ? company.logo.startsWith("http")
        ? company.logo
        : `${API_HOST}${company.logo}`
      : undefined;

    // The description is formatted text. It is cleaned before it is shown.
    const hasDescription = richTextToPlain(company.description).length > 0;
    const descriptionHtml = sanitizeRichText(company.description);
    const hasAnything =
      hasDescription || company.locations.length > 0 || company.images.length > 0;

    const lightboxImages = company.images;
    const showPrev = () =>
      setLightboxIndex((prev) =>
        prev === null ? prev : (prev - 1 + lightboxImages.length) % lightboxImages.length
      );
    const showNext = () =>
      setLightboxIndex((prev) => (prev === null ? prev : (prev + 1) % lightboxImages.length));

    content = (
      <>
        {backToJobButton}
        {backButton}
        {adminReturnButton}

        {/* Header */}
        <Paper withBorder p="xl" radius="md" mb="lg" bg="white">
          <Group gap="lg" wrap="nowrap">
            <Avatar src={logo} alt={company.name} size={96} radius="md" color="green">
              {company.name?.[0]?.toUpperCase() || "C"}
            </Avatar>
            <Box>
              <Title order={2} style={{ color: "#16A34A" }}>
                {company.name}
              </Title>
              {company.companyPhone && (
                <Group gap={6} mt={6}>
                  <IconPhone size={16} color="#64748B" />
                  <Text size="sm" c="dimmed">
                    {company.companyPhone}
                  </Text>
                </Group>
              )}
            </Box>
          </Group>
        </Paper>

        {/* About */}
        {hasDescription && (
          <Paper withBorder p="xl" radius="md" mb="lg" bg="white">
            <Title order={4} mb="md">
              About the Company
            </Title>
            <style>{`
              .company-description { font-size: 0.875rem; color: #334155; line-height: 1.6; word-break: break-word; }
              .company-description ul, .company-description ol { margin: 0.25rem 0; padding-left: 1.5rem; }
              .company-description ul { list-style: disc; }
              .company-description ol { list-style: decimal; }
            `}</style>
            <div
              className="company-description"
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
            />
          </Paper>
        )}

        {/* Locations */}
        {company.locations.length > 0 && (
          <Paper withBorder p="xl" radius="md" mb="lg" bg="white">
            <Group gap="xs" mb="md">
              <IconMapPin size={22} color="#16A34A" />
              <Title order={4}>Locations</Title>
            </Group>
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
              {company.locations.map((loc, index) => {
                const hasPin = loc.latitude !== 0 && loc.longitude !== 0;
                return (
                  <Paper
                    key={loc.id}
                    withBorder
                    p="md"
                    radius="md"
                    style={{ backgroundColor: "var(--mantine-color-gray-0)" }}
                  >
                    <Stack gap="xs">
                      <Group justify="space-between" align="center">
                        <Group gap="xs">
                          <Badge size="md" style={{ backgroundColor: "#16A34A", color: "#FFFFFF" }}>
                            {loc.title || `Branch ${index + 1}`}
                          </Badge>
                          {loc.country && (
                            <Badge variant="outline" color="gray" size="md">
                              {loc.country}
                            </Badge>
                          )}
                        </Group>
                        {hasPin && (
                          <Anchor
                            href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            size="xs"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                              color: "#16A34A",
                              fontWeight: 600,
                            }}
                          >
                            View Map <IconExternalLink size={12} color="#16A34A" />
                          </Anchor>
                        )}
                      </Group>
                      <Text size="sm" fw={500}>
                        {loc.displayAddress || "No address specified"}
                      </Text>
                      {loc.postalCodes && (
                        <Text size="xs" c="dimmed">
                          Postal Code: <span style={{ fontWeight: 600 }}>{loc.postalCodes}</span>
                        </Text>
                      )}
                    </Stack>
                  </Paper>
                );
              })}
            </SimpleGrid>
          </Paper>
        )}

        {/* Photos */}
        {company.images.length > 0 && (
          <Paper withBorder p="xl" radius="md" mb="lg" bg="white">
            <Group gap="xs" mb="md">
              <IconPhoto size={22} color="#16A34A" />
              <Title order={4}>Photos</Title>
            </Group>
            <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
              {company.images.map((img, index) => (
                <Paper
                  key={img}
                  withBorder
                  radius="md"
                  style={{ cursor: "pointer", overflow: "hidden", height: 175 }}
                  onClick={() => setLightboxIndex(index)}
                >
                  <img
                    src={`${API_HOST}${img}`}
                    alt={`${company.name} photo ${index + 1}`}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                </Paper>
              ))}
            </SimpleGrid>
          </Paper>
        )}

        {!hasAnything && (
          <Text c="dimmed" ta="center" py="xl">
            This company hasn't shared more details yet.
          </Text>
        )}

        <Modal
          opened={lightboxIndex !== null}
          onClose={() => setLightboxIndex(null)}
          size="xl"
          centered
          title={lightboxIndex !== null ? `${lightboxIndex + 1} / ${lightboxImages.length}` : ""}
        >
          {lightboxIndex !== null && (
            <Stack>
              <img
                src={`${API_HOST}${lightboxImages[lightboxIndex]}`}
                alt={`${company.name} photo ${lightboxIndex + 1}`}
                style={{ width: "100%", maxHeight: "70vh", objectFit: "contain" }}
              />
              <Group justify="space-between">
                <Button variant="default" leftSection={<IconChevronLeft size={16} />} onClick={showPrev}>
                  Previous
                </Button>
                <Button variant="default" rightSection={<IconChevronRight size={16} />} onClick={showNext}>
                  Next
                </Button>
              </Group>
            </Stack>
          )}
        </Modal>
      </>
    );
  }

  return (
    <AppShell header={{ height: 60 }} footer={{ height: "auto" }} padding="md">
      <ClientSiteHeader />
      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          {content}
        </Container>
      </AppShell.Main>
      <ClientSiteFooter />
    </AppShell>
  );
}