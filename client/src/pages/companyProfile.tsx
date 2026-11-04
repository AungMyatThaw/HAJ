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
  Divider,
} from "@mantine/core";
import {
  IconX,
  IconChevronLeft,
  IconChevronRight,
  IconMapPin,
  IconExternalLink,
  IconPhoto,
  IconBuilding,
  IconPhone,
  IconEdit,
  IconPlus,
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

    if (!isChiefAdminUser(admin)) {
      navigate("/dashboard");
      return;
    }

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

  const descriptionHtml = sanitizeRichText(company.description);
  const hasDescription = richTextToPlain(company.description).length > 0;

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminSiteHeader />

      <style>{`
        .company-description { font-size: 0.925rem; color: #334155; line-height: 1.7; word-break: break-word; }
        .company-description ul, .company-description ol { margin: 0.5rem 0; padding-left: 1.5rem; }
        .company-description ul { list-style: disc; }
        .company-description ol { list-style: decimal; }
        .profile-card { transition: all 150ms ease; }
        .profile-card:hover { border-color: #CBD5E1; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
      `}</style>

      <Container size="xl" py={32}>
        <Title order={2} fw={700} c="#1E293B" mb={16}>
          {isChief ? "Chief Admin Dashboard" : "Admin Dashboard"}
        </Title>
        {isChief && <AdminTabs />}

        {/* ── Company Header Hero Card ────────────────────────────── */}
        <Paper 
          withBorder 
          p="xl" 
          radius="lg" 
          mb="xl" 
          bg="white" 
          shadow="xs"
          style={{ borderTop: "4px solid #16A34A" }}
        >
          <Group justify="space-between" align="center" wrap="wrap" gap="md">
            <Group gap="lg" align="center">
              <Avatar
                src={logoUrl}
                alt={company.name}
                size={80}
                radius="md"
                color="green"
                variant="light"
                style={{ border: "1px solid #E2E8F0", boxShadow: "0 2px 4px rgba(0,0,0,0.04)" }}
              >
                {company.name?.[0]?.toUpperCase() || "C"}
              </Avatar>
              <Stack gap={4}>
                <Group gap="xs">
                  <Title order={2} c="#0F172A" fw={800}>
                    {company.name}
                  </Title>
{/*                  <Badge variant="light" color="green" size="sm" radius="sm">
                    Verified Company
                  </Badge>*/}
                </Group>
                <Group gap="md" c="dimmed" mt={2}>
                  <Group gap={6}>
                    <IconPhone size={15} color="#64748B" />
                    <Text size="sm">{company.companyPhone || "No phone specified"}</Text>
                  </Group>
{/*                  <Text size="sm" c="gray.3">•</Text>
                  <Group gap={6}>
                    <IconBuilding size={15} color="#64748B" />
                    <Text size="sm">Prefix: <span style={{ fontWeight: 600, color: "#334155" }}>{company.prefix || "N/A"}</span></Text>
                  </Group>*/}
                </Group>
              </Stack>
            </Group>

            {isChief && (
              <Button 
                leftSection={<IconEdit size={16} />} 
                color="green" 
                variant="light"
                radius="md" 
                onClick={openEdit}
              >
                Edit Company Info
              </Button>
            )}
          </Group>
        </Paper>

        {/* ── About the Company Section ───────────────────────────── */}
        <Paper withBorder p="xl" radius="lg" mb="xl" bg="white" shadow="xs" className="profile-card">
          <Group justify="space-between" align="center" mb="md">
            <Title order={4} c="#1E293B" fw={700}>
              About the Company
            </Title>
            {isChief && (
              <Button 
                variant="subtle" 
                color="green" 
                size="xs" 
                onClick={openEdit}
                leftSection={<IconEdit size={14} />}
              >
                {hasDescription ? "Edit Description" : "Add Description"}
              </Button>
            )}
          </Group>

          <Divider mb="md" color="gray.1" />

          {hasDescription ? (
            <div
              className="company-description"
              dangerouslySetInnerHTML={{ __html: descriptionHtml }}
            />
          ) : (
            <Text size="sm" c="dimmed" fs="italic">
              No company description provided yet. Click edit to add details about your company.
            </Text>
          )}
        </Paper>

        {/* ── Branch Locations Section ────────────────────────────── */}
        <Paper withBorder p="xl" radius="lg" mb="xl" bg="white" shadow="xs" className="profile-card">
          <Group justify="space-between" align="center" mb="md">
            <Group gap="sm" align="center">
              <Box p={6} bg="green.0" style={{ borderRadius: 8, display: "flex" }}>
                <IconMapPin size={20} color="#16A34A" />
              </Box>
              <Title order={4} c="#1E293B" fw={700}>
                Branch Locations
              </Title>
              <Badge size="sm" variant="filled" color="green" radius="xl">
                {locations.length} {locations.length === 1 ? "Branch" : "Branches"}
              </Badge>
            </Group>
            {isChief && (
              <Button 
                variant="subtle" 
                color="green" 
                size="xs" 
                onClick={openEdit}
                leftSection={<IconPlus size={14} />}
              >
                Manage Branches
              </Button>
            )}
          </Group>

          <Divider mb="md" color="gray.1" />

          {locations.length === 0 ? (
            <Stack align="center" py="lg" gap="xs">
              <Text size="sm" c="dimmed">
                No branch locations registered yet.
              </Text>
              {isChief && (
                <Button variant="light" color="green" size="xs" radius="md" onClick={openEdit} leftSection={<IconPlus size={14} />}>
                  Add Branch Location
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
                  bg="gray.0"
                  style={{ borderColor: "#E2E8F0" }}
                >
                  <Stack gap="xs">
                    <Group justify="space-between" align="center">
                      <Group gap="xs">
                        <Text fw={700} size="sm" c="#0F172A">
                          {loc.title || `Branch ${index + 1}`}
                        </Text>
                        {loc.country && (
                          <Badge variant="outline" color="gray" size="xs">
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
                          View Map <IconExternalLink size={12} />
                        </Anchor>
                      )}
                    </Group>

                    <Text size="sm" c="dark.6">
                      {loc.displayAddress || loc.address || "No address specified"}
                    </Text>

                    <Group gap="xs" mt={2} wrap="wrap">
                      {loc.postalCodes && (
                        <Text size="xs" c="dimmed">
                          Postal Code: <span style={{ fontWeight: 600, color: "#475569" }}>{loc.postalCodes}</span>
                        </Text>
                      )}
                      {Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0 && (
                        <>
                          {loc.postalCodes && <Text size="xs" c="dimmed">•</Text>}
                          <Text size="xs" c="dimmed">
                            GPS: {Number(loc.latitude).toFixed(4)}, {Number(loc.longitude).toFixed(4)}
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

        {/* ── Company Images Section ──────────────────────────────── */}
        <Paper withBorder p="xl" radius="lg" mb="xl" bg="white" shadow="xs" className="profile-card">
          <Group justify="space-between" align="center" mb="md">
            <Group gap="sm" align="center">
              <Box p={6} bg="green.0" style={{ borderRadius: 8, display: "flex" }}>
                <IconPhoto size={20} color="#16A34A" />
              </Box>
              <Title order={4} c="#1E293B" fw={700}>
                Company Gallery
              </Title>
              <Badge size="sm" variant="light" color="green" radius="xl">
                {images.length} {images.length === 1 ? "Photo" : "Photos"}
              </Badge>
            </Group>
            {isChief && (
              <Button 
                variant="subtle" 
                color="green" 
                size="xs" 
                onClick={openEdit}
                leftSection={<IconPlus size={14} />}
              >
                Manage Photos
              </Button>
            )}
          </Group>

          <Divider mb="md" color="gray.1" />

          {images.length === 0 ? (
            <Text size="sm" c="dimmed" py="sm">No gallery photos uploaded yet.</Text>
          ) : (
            <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="md">
              {visibleImages.map((img: string, index: number) => {
                const isLastTile = index === visibleImages.length - 1;
                const showOverflow = isLastTile && overflowCount > 0;
                return (
                  <Paper
                    key={img}
                    withBorder
                    radius="md"
                    style={{ 
                      position: "relative", 
                      cursor: "pointer", 
                      overflow: "hidden", 
                      height: 160,
                      borderColor: "#E2E8F0",
                      transition: "transform 150ms ease" 
                    }}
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
                          backgroundColor: "rgba(15, 23, 42, 0.65)",
                          backdropFilter: "blur(2px)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "white",
                          fontWeight: 700,
                          fontSize: 18,
                        }}
                      >
                        +{overflowCount} more
                      </Box>
                    )}
                  </Paper>
                );
              })}
            </SimpleGrid>
          )}
        </Paper>

        {/* ── Image Lightbox Modal ────────────────────────────────── */}
        {lightboxIndex !== null && images.length > 0 && (
          <Box
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 23, 42, 0.92)",
              backdropFilter: "blur(4px)",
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
              style={{ position: "absolute", top: 24, right: 24, zIndex: 2 }}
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
              style={{ position: "absolute", left: 24, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}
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
              style={{ position: "absolute", right: 24, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}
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
              style={{ maxWidth: "85%", maxHeight: "85%", objectFit: "contain", borderRadius: 8 }}
              onClick={(e) => e.stopPropagation()}
            />

            <Text style={{ position: "absolute", bottom: 24, color: "white", fontWeight: 500 }} size="sm">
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