import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Container,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconCheck,
  IconExternalLink,
  IconMapPin,
  IconPhoto,
} from "@tabler/icons-react";
import { useRequireAdmin, isChiefAdminUser } from "../utils/adminCheck";
import AdminSiteHeader from "../components/AdminSiteHeader";
import AdminTabs from "../components/AdminTabs";

const HOST = "http://localhost:5000";
const API = `${HOST}/api`;

interface LocationRow {
  id: number;
  title: string;
  displayAddress: string;
  address?: string;
}

interface CompanyInfo {
  id: number;
  name: string;
  images: string[];
  locations: LocationRow[];
}

function Page({ children }: { children: ReactNode }) {
  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      <AdminSiteHeader />
      <Container size="xl" py={32}>
        <Title order={2} fw={700} c="#1E293B" mb={16}>
          Chief Admin Dashboard
        </Title>
        <AdminTabs />
        {children}
      </Container>
    </Box>
  );
}

export default function CompanyDisplay() {
  const navigate = useNavigate();
  const admin = useRequireAdmin();

  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [selectedLocationIds, setSelectedLocationIds] = useState<number[]>([]);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!admin) return;

    // Only the chief admin can use this page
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

    async function load() {
      try {
        setLoading(true);
        setLoadError(null);

        const [companyRes, displayRes] = await Promise.all([
          fetch(`${API}/companies/${companyId}`),
          fetch(`${API}/company-display/${companyId}`),
        ]);
        if (!companyRes.ok || !displayRes.ok) {
          throw new Error("Failed to load the display settings.");
        }

        const companyData = await companyRes.json();
        const display = await displayRes.json();
        if (!isMounted) return;

        setCompany({
          id: companyData.id,
          name: companyData.name,
          images: Array.isArray(companyData.images) ? companyData.images : [],
          locations: Array.isArray(companyData.locations) ? companyData.locations : [],
        });
        setSelectedLocationIds(Array.isArray(display.locationIds) ? display.locationIds : []);
        setSelectedImages(Array.isArray(display.images) ? display.images : []);
      } catch (err) {
        if (isMounted) setLoadError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    load();
    return () => {
      isMounted = false;
    };
  }, [admin?.id, admin?.username, navigate]);

  const toggleLocation = (id: number) => {
    setSaved(false);
    setSelectedLocationIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleImage = (img: string) => {
    setSaved(false);
    setSelectedImages((prev) =>
      prev.includes(img) ? prev.filter((x) => x !== img) : [...prev, img]
    );
  };

  const selectAllLocations = (all: boolean) => {
    if (!company) return;
    setSaved(false);
    setSelectedLocationIds(all ? company.locations.map((l) => l.id) : []);
  };

  const selectAllImages = (all: boolean) => {
    if (!company) return;
    setSaved(false);
    setSelectedImages(all ? [...company.images] : []);
  };

  const handleSave = async () => {
    if (!company) return;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      // Keep the company's own order
      const locationIds = company.locations
        .map((l) => l.id)
        .filter((id) => selectedLocationIds.includes(id));
      const images = company.images.filter((img) => selectedImages.includes(img));

      const res = await fetch(`${API}/company-display/${company.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationIds, images }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? "Failed to save.");
      }
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !admin) {
    return (
      <Page>
        <Group justify="center" py="xl">
          <Loader color="green" size="lg" />
        </Group>
      </Page>
    );
  }

  if (loadError || !company) {
    return (
      <Page>
        <Text c="red" ta="center" py="xl">
          {loadError || "Company not found."}
        </Text>
      </Page>
    );
  }

  return (
    <Page>
      <Group justify="space-between" align="flex-start" mb="lg">
        <Box>
          <Title order={3}>Company Display</Title>
          <Text size="sm" c="dimmed">
            Choose which addresses and photos job seekers see on your public company page.
          </Text>
        </Box>
        <Group gap="xs">
          <Button
            variant="default"
            radius="md"
            leftSection={<IconArrowLeft size={16} />}
            onClick={() => navigate("/admin/company-profile")}
          >
            Back
          </Button>
          <Button
            variant="outline"
            color="green"
            radius="md"
            rightSection={<IconExternalLink size={16} />}
            onClick={() => window.open(`/companies/${company.id}`, "_blank")}
          >
            View public page
          </Button>
        </Group>
      </Group>

      {/* Addresses */}
      <Paper withBorder p="xl" radius="md" mb="lg">
        <Group justify="space-between" align="center" mb="md">
          <Group gap="xs">
            <IconMapPin size={22} color="#16A34A" />
            <Title order={4}>Addresses</Title>
            <Badge color="green" variant="light">
              {selectedLocationIds.length} of {company.locations.length} shown
            </Badge>
          </Group>
          <Group gap="xs">
            <Button variant="subtle" size="xs" onClick={() => selectAllLocations(true)}>
              Select all
            </Button>
            <Button variant="subtle" size="xs" color="gray" onClick={() => selectAllLocations(false)}>
              Clear
            </Button>
          </Group>
        </Group>

        {company.locations.length === 0 ? (
          <Text size="sm" c="dimmed">
            No branch locations yet. Add them from Edit Company Information.
          </Text>
        ) : (
          <Stack gap="sm">
            {company.locations.map((loc, index) => (
              <Paper key={loc.id} withBorder p="md" radius="md">
                <Checkbox
                  color="green"
                  checked={selectedLocationIds.includes(loc.id)}
                  onChange={() => toggleLocation(loc.id)}
                  label={
                    <Box>
                      <Text size="sm" fw={600}>
                        {loc.title || `Branch ${index + 1}`}
                      </Text>
                      <Text size="sm" c="dimmed">
                        {loc.displayAddress || loc.address || "No address specified"}
                      </Text>
                    </Box>
                  }
                />
              </Paper>
            ))}
          </Stack>
        )}
      </Paper>

      {/* Images */}
      <Paper withBorder p="xl" radius="md" mb="lg">
        <Group justify="space-between" align="center" mb="md">
          <Group gap="xs">
            <IconPhoto size={22} color="#16A34A" />
            <Title order={4}>Photos</Title>
            <Badge color="green" variant="light">
              {selectedImages.length} of {company.images.length} shown
            </Badge>
          </Group>
          <Group gap="xs">
            <Button variant="subtle" size="xs" onClick={() => selectAllImages(true)}>
              Select all
            </Button>
            <Button variant="subtle" size="xs" color="gray" onClick={() => selectAllImages(false)}>
              Clear
            </Button>
          </Group>
        </Group>

        {company.images.length === 0 ? (
          <Text size="sm" c="dimmed">
            No photos yet. Upload them from Edit Company Information.
          </Text>
        ) : (
          <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
            {company.images.map((img, index) => {
              const selected = selectedImages.includes(img);
              return (
                <Paper
                  key={img}
                  withBorder
                  radius="md"
                  onClick={() => toggleImage(img)}
                  style={{
                    position: "relative",
                    cursor: "pointer",
                    overflow: "hidden",
                    height: 150,
                    borderColor: selected ? "#16A34A" : undefined,
                    borderWidth: selected ? 2 : 1,
                    opacity: selected ? 1 : 0.6,
                  }}
                >
                  <img
                    src={`${HOST}${img}`}
                    alt={`Company photo ${index + 1}`}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                  <Box style={{ position: "absolute", top: 8, right: 8, pointerEvents: "none" }}>
                    <Checkbox checked={selected} readOnly color="green" aria-label="Show this photo" />
                  </Box>
                </Paper>
              );
            })}
          </SimpleGrid>
        )}
      </Paper>

      {selectedLocationIds.length === 0 && selectedImages.length === 0 && (
        <Text size="xs" c="dimmed" ta="right" mb="xs">
          Nothing is selected yet, so job seekers see no addresses or photos.
        </Text>
      )}
      {saveError && (
        <Text c="red" size="sm" ta="right" mb="xs">
          {saveError}
        </Text>
      )}
      {saved && (
        <Alert color="green" variant="light" icon={<IconCheck size={16} />} mb="md">
          Saved. Job seekers now see this selection.
        </Alert>
      )}
      <Group justify="flex-end">
        <Button color="green" radius="md" loading={saving} onClick={handleSave}>
          Save Selection
        </Button>
      </Group>
    </Page>
  );
}