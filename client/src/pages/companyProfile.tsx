import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Box,
  Container,
  Group,
  Text,
  Title,
  Button,
  Avatar,
  SimpleGrid,
  Paper,
  ActionIcon,
  Loader,
  Stack,
  Badge,
  Anchor,
  Alert,
} from "@mantine/core";
import {
  IconX,
  IconChevronLeft,
  IconChevronRight,
  IconMapPin,
  IconExternalLink,
  IconPhoto,
  IconAlertCircle,
} from "@tabler/icons-react";
import { useRequireAdmin, isChiefAdminUser } from "../utils/adminCheck";
import { sanitizeRichText, richTextToPlain } from "../utils/sanitizeRichText";
import AdminSiteHeader from "../components/AdminSiteHeader";
import AdminTabs from "../components/AdminTabs";
import CompanyEditModal from "../components/companyEditModal";
import { useDisclosure } from "@mantine/hooks";

interface LocationRow {
  id: number;
  companyId: number;
  title: string;
  displayAddress: string;
  address?: string;
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
}

interface CompanyDetail {
  id: number;
  name: string;
  prefix: string;
  logo?: string;
  companyPhone: string;
  description?: string;
  images: string[];
  locations: LocationRow[];
}

const MAX_VISIBLE_IMAGES = 6;

export default function CompanyProfile() {
  const navigate = useNavigate();
  const admin = useRequireAdmin();
  const isChief = isChiefAdminUser(admin);

  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editOpened, { open: openEdit, close: closeEdit }] = useDisclosure(false);

  useEffect(() => {
    if (!admin) return;

    // Normal admins cannot access or edit company profile
    if (!isChiefAdminUser(admin)) {
      navigate("/dashboard");
      return;
    }

    // If companyId is unset, redirect chief admin to create company profile
    if (!admin.companyId || admin.companyId <= 0) {
      navigate("/admin/company/new");
      return;
    }

    const companyId = admin.companyId;

    let isMounted = true;
    const fetchCompany = async () => {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch(`http://localhost:5000/api/companies/${companyId}`);
        if (!res.ok) throw new Error("Failed to load company profile.");

        const data = await res.json();
        if (!isMounted) return;
        setCompany({
          ...data,
          images: Array.isArray(data.images) ? data.images : [],
          locations: Array.isArray(data.locations) ? data.locations : [],
        });
      } catch (err) {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchCompany();
    return () => {
      isMounted = false;
    };
  }, [admin?.id, admin?.username, navigate]);

  if (loading || !admin) {
    return (
      <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        <AdminSiteHeader />
        <Container size="xl" py={32}>
          <Title order={2} fw={700} c="#1E293B" mb={16}>
            {isChief ? "Chief Admin Dashboard" : "Admin Dashboard"}
          </Title>
          {isChief && <AdminTabs />}
          <Group justify="center" py="xl">
            <Loader color="green" size="lg" />
          </Group>
        </Container>
      </Box>
    );
  }

  if (error || !company) {
    return (
      <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        <AdminSiteHeader />
        <Container size="xl" py={32}>
          <Title order={2} fw={700} c="#1E293B" mb={16}>
            {isChief ? "Chief Admin Dashboard" : "Admin Dashboard"}
          </Title>
          {isChief && <AdminTabs />}
          <Text c="red" ta="center" py="xl">
            {error || "Company not found."}
          </Text>
        </Container>
      </Box>
    );
  }

  const logoUrl = company.logo
    ? company.logo.startsWith("http")
      ? company.logo
      : `http://localhost:5000${company.logo}`
    : null;

  const images = company.images || [];
  const locations = company.locations || [];
  const visibleImages = images.slice(0, MAX_VISIBLE_IMAGES);
  const overflowCount = images.length - MAX_VISIBLE_IMAGES;

  // The description is formatted text. It is cleaned before it is shown.
  const descriptionHtml = sanitizeRichText(company.description);
  const hasDescription = richTextToPlain(company.description).length > 0;

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminSiteHeader />

      <style>{`
        .company-description { font-size: 0.875rem; color: #334155; line-height: 1.6; word-break: break-word; }
        .company-description ul, .company-description ol { margin: 0.25rem 0; padding-left: 1.5rem; }
        .company-description ul { list-style: disc; }
        .company-description ol { list-style: decimal; }
      `}</style>

      <Container size="xl" py={32}>
        <Title order={2} fw={700} c="#1E293B" mb={16}>
          {isChief ? "Chief Admin Dashboard" : "Admin Dashboard"}
        </Title>
        {isChief && <AdminTabs />}

        {/* Company Header Card */}
        <Paper withBorder p="xl" radius="md" mb="lg">
          <Group justify="space-between" align="center">
            <Group gap="md">
              {logoUrl ? (
                <Avatar src={logoUrl} alt={company.name} size={64} radius="md" />
              ) : (
                <Avatar color="green" radius="md" size={64}>
                  {company.name?.[0]?.toUpperCase() || "C"}
                </Avatar>
              )}
              <Box>
                <>
                  <Title order={2} style={{ color: "#16A34A" }}>
                    {company.name}
                  </Title>
                  <Text size="sm" c="dimmed">
                    Phone: {company.companyPhone || "N/A"}
                  </Text>
                </>
              </Box>
            </Group>
            {isChief && (
              <Button className="btn-outline-green" radius="md" onClick={openEdit}>
                Edit Company Information
              </Button>
            )}
          </Group>
        </Paper>

        {/* Company Description Section */}
        <Paper withBorder p="xl" radius="md" mb="lg">
          <Group justify="space-between" align="center" mb="md">
            <Title order={4}>About the Company</Title>
            {isChief && (
              <Button variant="subtle" size="xs" onClick={openEdit}>
                {hasDescription ? "Edit Description" : "Add Description"}
              </Button>
            )}
          </Group>

          {hasDescription ? (
            <div
              className="company-description"
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
            />
          ) : (
            <Text size="sm" c="dimmed">
              No company description yet.
            </Text>
          )}
        </Paper>

        {/* Branch Locations Section */}
        <Paper withBorder p="xl" radius="md" mb="lg">
          <Group justify="space-between" align="center" mb="md">
            <Group gap="xs" style={{alignItems: "center"}}>
              <IconMapPin size={22} color="#16A34A" />
              <Title order={4}>Branch Locations</Title>
              <Badge size="md" h={30} style={{ backgroundColor: "#16A34A", color: "#FFFFFF" }}>
                {locations.length} {locations.length === 1 ? "Branch" : "Branches"}
              </Badge>
            </Group>
            {isChief && (
              <Button variant="subtle" size="md" onClick={openEdit}>
                Manage Branches
              </Button>
            )}
          </Group>

          {locations.length === 0 ? (
            <Stack align="center" py="md" gap="xs">
              <Text size="sm" c="dimmed">
                No branch locations registered yet.
              </Text>
              {isChief && (
                <Button variant="light" color="green" size="xs" onClick={openEdit}>
                  + Add Branch Location
                </Button>
              )}
            </Stack>
          ) : (
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
              {locations.map((loc: LocationRow, index: number) => (
                <Paper
                  key={`branch-${loc.id || index}-${index}`}
                  withBorder
                  p="md"
                  radius="md"
                  style={{ backgroundColor: "var(--mantine-color-gray-0)" }}
                >
                  <Stack gap="xs">
                    <Group justify="space-between" align="center">
                      <Group gap="xs">
                        <Badge size="md" h={30} style={{ backgroundColor: "#16A34A", color: "#FFFFFF" }}>
                          {loc.title || `Branch ${index + 1}`}
                        </Badge>
                        {loc.country && (
                          <Badge variant="outline" color="gray" size="md" h={30} fz="10">
                            {loc.country}
                          </Badge>
                        )}
                      </Group>
                      {Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0 && (
                        <Anchor
                          href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          size="xs"
                          style={{ display: "flex", alignItems: "center", gap: 4, color: "#16A34A", fontWeight: 600 }}
                        >
                          View Map <IconExternalLink size={12} color="#16A34A" />
                        </Anchor>
                      )}
                    </Group>

                    <Text size="sm" fw={500} c="dark.7">
                      {loc.displayAddress || loc.address || "No address specified"}
                    </Text>

                    <Group gap="xs" mt={4} wrap="wrap">
                      {loc.postalCodes && (
                        <Text size="xs" c="dimmed">
                          Postal Code: <span style={{ fontWeight: 600 }}>{loc.postalCodes}</span>
                        </Text>
                      )}
                      {Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0 && (
                        <>
                          {loc.postalCodes && <Text size="xs" c="dimmed">•</Text>}
                          <Text size="xs" c="dimmed">
                            Coordinates: {Number(loc.latitude).toFixed(4)}, {Number(loc.longitude).toFixed(4)}
                          </Text>
                        </>
                      )}
                    </Group>
                  </Stack>
                </Paper>
              ))}
            </SimpleGrid>
          )}
        </Paper>

        {/* Company Images Section */}
        <Paper withBorder p="xl" radius="md" mb="lg">
          <Group justify="space-between" align="center" mb="md">
            <Group gap="xs">
              <IconPhoto size={22} color="#16A34A" />
              <Title order={4}>Company Images</Title>
              <Badge color="green" variant="light" size="sm">
                {images.length} {images.length === 1 ? "Photo" : "Photos"}
              </Badge>
            </Group>
            {isChief && (
              <Button variant="subtle" size="xs" onClick={openEdit}>
                Manage Photos
              </Button>
            )}
          </Group>

          {images.length === 0 && (
            <Text size="sm" c="dimmed">No images uploaded yet.</Text>
          )}

          {images.length > 0 && (
            <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
              {visibleImages.map((img: string, index: number) => {
                const isLastTile = index === visibleImages.length - 1;
                const showOverflow = isLastTile && overflowCount > 0;
                return (
                  <Paper
                    key={img}
                    withBorder
                    radius="md"
                    style={{ position: "relative", cursor: "pointer", overflow: "hidden", height: 175}}
                    onClick={() => setLightboxIndex(index)}
                  > 
                    <img
                      src={`http://localhost:5000${img}`}
                      alt={`Company photo ${index + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                    {showOverflow && (
                      <Box
                        style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(0,0,0,0.55)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "white",
                          fontWeight: 700,
                          fontSize: 16,
                        }}
                      >
                        +{overflowCount}
                      </Box>
                    )}
                  </Paper>
                );
              })}
            </SimpleGrid>
          )}
        </Paper>

        {lightboxIndex !== null && images.length > 0 && (
          <Box
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.9)",
              zIndex: 1000,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            onClick={() => setLightboxIndex(null)}
          >
            <ActionIcon
              variant="subtle"
              color="gray.0"
              size="xl"
              style={{ position: "absolute", top: 20, right: 20, zIndex: 2 }}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex(null);
              }}
            >
              <IconX size={28} />
            </ActionIcon>

            <ActionIcon
              variant="subtle"
              color="gray.0"
              size="xl"
              style={{ position: "absolute", left: 20, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((prev) => (prev !== null ? (prev - 1 + images.length) % images.length : prev));
              }}
            >
              <IconChevronLeft size={32} />
            </ActionIcon>

            <ActionIcon
              variant="subtle"
              color="gray.0"
              size="xl"
              style={{ position: "absolute", right: 20, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((prev) => (prev !== null ? (prev + 1) % images.length : prev));
              }}
            >
              <IconChevronRight size={32} />
            </ActionIcon>

            <img
              src={`http://localhost:5000${images[lightboxIndex]}`}
              alt={`Company photo ${lightboxIndex + 1}`}
              style={{ maxWidth: "85%", maxHeight: "85%", objectFit: "contain" }}
              onClick={(e) => e.stopPropagation()}
            />

            <Text style={{ position: "absolute", bottom: 20, color: "white" }} size="sm">
              {lightboxIndex + 1} / {images.length}
            </Text>
          </Box>
        )}

        {isChief && (
          <CompanyEditModal
            opened={editOpened}
            onClose={closeEdit}
            company={company}
            onSaved={(updated: CompanyDetail) =>
              setCompany({
                ...updated,
                images: Array.isArray(updated.images) ? updated.images : [],
                locations: Array.isArray(updated.locations) ? updated.locations : [],
              })
            }
          />
        )}
       
      </Container>
    </Box>
  );
}