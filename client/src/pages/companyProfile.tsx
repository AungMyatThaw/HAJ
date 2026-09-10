import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box, Container, Group, Text, Title, Button, Avatar,
  SimpleGrid, Paper, ActionIcon, Loader, Stack, Badge, Anchor,
} from "@mantine/core";
import { IconX, IconChevronLeft, IconChevronRight, IconPlus, IconMapPin, IconExternalLink, IconPhoto } from "@tabler/icons-react";
import { useRequireAdmin } from "../utils/adminCheck";
import { clearCurrentAdmin } from "../utils/auth";
import AdminHeader from "../components/adminHeader";
import AdminTabs from "../components/AdminTabs";
import CompanyEditModal from "../components/companyEditModal";
import { useDisclosure } from "@mantine/hooks";

interface CompanyDetail {
  id: number;
  name: string;
  logo: string;
  companyPhone?: string;
  phoneNumber?: string;
  images: string[];
  locations: any[];
}

const MAX_VISIBLE_IMAGES = 6;

export default function CompanyProfile() {
  const navigate = useNavigate();
  const admin = useRequireAdmin();

  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editOpened, { open: openEdit, close: closeEdit }] = useDisclosure(false);

  const handleLogout = () => {
    clearCurrentAdmin();
    navigate("/login");
  };

  useEffect(() => {
    if (!admin) return;

    if (!admin.companyId) {
      setError("No company linked to this admin account.");
      setLoading(false);
      return;
    }

    const companyId = admin.companyId;

    const fetchCompany = async () => {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch(`http://localhost:5000/api/companies/${companyId}`);
        if (!res.ok) throw new Error("Failed to load company profile.");

        const data = await res.json();
        setCompany({
          ...data,
          images: Array.isArray(data.images) ? data.images : [],
          locations: Array.isArray(data.locations) ? data.locations : [],
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
    };

    fetchCompany();
  }, [admin?.companyId]);

  if (loading || !admin) {
    return (
      <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        {admin && (
          <AdminHeader
            company={company}
            admin={admin}
            onEditCompany={openEdit}
            onLogout={handleLogout}
          />
        )}
        <Container size="xl" py={30}>
          <Group justify="center" py="xl"><Loader /></Group>
        </Container>
      </Box>
    );
  }

  if (error || !company) {
    return (
      <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        <AdminHeader
          company={null}
          admin={admin}
          onEditCompany={() => {}}
          onLogout={handleLogout}
        />
        <Container size="xl" py={30}>
          <Box mb={24}>
            <Title order={2} className="text-h6 text-heading-primary" style={{ fontWeight: 800 }}>
              {admin.role === "chief_admin" ? "Chief Admin Dashboard" : "Job Portal Admin Console"}
            </Title>
          </Box>
          <AdminTabs />
          <Paper withBorder p="xl" radius="md" mt="lg">
            <Stack align="center" gap="sm">
              <Text c="dimmed">{error ?? "Company not found."}</Text>
              <Button
                color="green"
                leftSection={<IconPlus size={16} />}
                onClick={() => navigate("/admin/company/new")}
              >
                Create Company Profile
              </Button>
            </Stack>
          </Paper>
        </Container>
      </Box>
    );
  }

  const images = company.images;
  const locations = Array.isArray(company.locations) ? company.locations : [];
  const visibleImages = images.slice(0, MAX_VISIBLE_IMAGES);
  const overflowCount = Math.max(0, images.length - MAX_VISIBLE_IMAGES);

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminHeader
        company={company}
        admin={admin}
        onEditCompany={openEdit}
        onLogout={handleLogout}
      />

      <Container size="xl" py={30}>
        <AdminTabs />

        <Box mb={24}>
          <Group justify="space-between" align="center">
            <Box>
              <Title order={2} className="text-h6 text-heading-primary" style={{ fontWeight: 800 }}>
                Company Profile
              </Title>
              <Text size="sm" className="text-body" style={{ color: "var(--color-heading-secondary)" }}>
                Overview and details of company branches and showcase
              </Text>
            </Box>
            <Group>
              <Button
                variant="subtle"
                color="green"
                leftSection={<IconPlus size={16} />}
                onClick={() => navigate("/admin/company/new")}
              >
                Create New Company
              </Button>
              <Button variant="default" onClick={openEdit}>
                Edit Company Profile
              </Button>
            </Group>
          </Group>
        </Box>

        <Paper withBorder p="xl" radius="md" mb="lg">
          <Avatar src={company.logo || undefined} radius="md" size={80} mb="md" />

          <Text fw={600} size="lg">{company.name}</Text>
          <Text size="sm" c="dimmed">
            Company Phone Number : {company.companyPhone || company.phoneNumber || "-"}
          </Text>
        </Paper>

        {/* Branch Locations Section */}
        <Paper withBorder p="xl" radius="md" mb="lg">
          <Group justify="space-between" align="center" mb="md">
            <Group gap="xs">
              <IconMapPin size={22} color="#16A34A" />
              <Title order={4}>Branch Locations</Title>
              <Badge color="green" variant="light" size="sm">
                {locations.length} {locations.length === 1 ? "Branch" : "Branches"}
              </Badge>
            </Group>
            <Button variant="subtle" size="xs" onClick={openEdit}>
              Manage Branches
            </Button>
          </Group>

          {locations.length === 0 ? (
            <Stack align="center" py="md" gap="xs">
              <Text size="sm" c="dimmed">
                No branch locations registered yet.
              </Text>
              <Button variant="light" color="green" size="xs" onClick={openEdit}>
                + Add Branch Location
              </Button>
            </Stack>
          ) : (
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
              {locations.map((loc, index) => (
                <Paper
                  key={loc.id || index}
                  withBorder
                  p="md"
                  radius="md"
                  style={{ backgroundColor: "var(--mantine-color-gray-0)" }}
                >
                  <Stack gap="xs">
                    <Group justify="space-between" align="center">
                      <Group gap="xs">
                        <Badge variant="filled" color="green" size="sm">
                          {loc.title || `Branch ${index + 1}`}
                        </Badge>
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
                          c="green"
                          style={{ display: "flex", alignItems: "center", gap: 4 }}
                        >
                          View Map <IconExternalLink size={12} />
                        </Anchor>
                      )}
                    </Group>

                    <Text size="sm" fw={500} c="dark.7">
                      {loc.address || "No address specified"}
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
            <Button variant="subtle" size="xs" onClick={openEdit}>
              Manage Photos
            </Button>
          </Group>
          {images.length === 0 && (
            <Text size="sm" c="dimmed">No images uploaded yet.</Text>
          )}

      {images.length > 0 && (
        <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
          {visibleImages.map((img, index) => {
            const isLastTile = index === visibleImages.length - 1;
            const showOverflow = isLastTile && overflowCount > 0;
            return (
              <Paper
                key={img}
                withBorder
                radius="md"
                style={{ position: "relative", cursor: "pointer", overflow: "hidden", aspectRatio: "1 / 1" }}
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
                      position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.55)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "white", fontWeight: 700, fontSize: 16,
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
            position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.9)", zIndex: 1000,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
          onClick={() => setLightboxIndex(null)}
        >
          <ActionIcon
            variant="subtle" color="gray.0" size="xl"
            style={{ position: "absolute", top: 20, right: 20, zIndex: 2 }}
            onClick={(e) => { e.stopPropagation(); setLightboxIndex(null); }}
          >
            <IconX size={28} />
          </ActionIcon>

          <ActionIcon
            variant="subtle" color="gray.0" size="xl"
            style={{ position: "absolute", left: 20, top: "50%", transform: "translateY(-50%)", zIndex: 2 }}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) => (prev !== null ? (prev - 1 + images.length) % images.length : prev));
            }}
          >
            <IconChevronLeft size={32} />
          </ActionIcon>

          <ActionIcon
            variant="subtle" color="gray.0" size="xl"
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

      <CompanyEditModal
        opened={editOpened}
        onClose={closeEdit}
        company={company}
        onSaved={(updated) =>
          setCompany({
            ...updated,
            images: Array.isArray(updated.images) ? updated.images : [],
            locations: Array.isArray(updated.locations) ? updated.locations : [],
          })
        }
      />
    </Container>
    </Box>
  );
}