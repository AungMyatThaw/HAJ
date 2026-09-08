import { useEffect, useState } from "react";
import {
  Box, Container, Group, Text, Title, Button, Avatar,
  SimpleGrid, Paper, ActionIcon, Loader,
} from "@mantine/core";
import { IconX, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { useRequireAdmin } from "../utils/adminCheck";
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
  const admin = useRequireAdmin();

  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editOpened, { open: openEdit, close: closeEdit }] = useDisclosure(false);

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

  if (loading) {
    return (
      <Container py="xl">
        <Group justify="center"><Loader /></Group>
      </Container>
    );
  }

  if (error || !company) {
    return (
      <Container py="xl">
        <Text c="red">{error ?? "Company not found."}</Text>
      </Container>
    );
  }

  const images = company.images;
  const visibleImages = images.slice(0, MAX_VISIBLE_IMAGES);
  const overflowCount = Math.max(0, images.length - MAX_VISIBLE_IMAGES);

  return (
    <Container py="xl">
      <Title order={3} mb="md">Chief Admin Dashboard</Title>

      <AdminTabs />

      <Group justify="space-between" mb="lg">
        <Title order={4}>Company Profile</Title>
        <Button variant="default" onClick={openEdit}>Edit Company Profile</Button>
      </Group>

      <Avatar src={company.logo || undefined} radius="md" size={80} mb="md" />

      <Text fw={600}>{company.name}</Text>
      <Text size="sm" c="dimmed" mb="md">
        Company Phone Number : {company.companyPhone || company.phoneNumber || "-"}
      </Text>

      <Text fw={600} mt="lg" mb="xs">Company Images</Text>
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
  );
}