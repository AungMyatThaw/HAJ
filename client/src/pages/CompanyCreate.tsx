import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Container,
  Paper,
  Stack,
  Group,
  Title,
  Text,
  TextInput,
  Button,
  Avatar,
  Divider,
  ActionIcon,
  SimpleGrid,
  FileButton,
  Alert,
  Box,
} from "@mantine/core";
import {
  IconX,
  IconPlus,
  IconUpload,
  IconArrowLeft,
  IconAlertCircle,
  IconBuilding,
  IconMapPin,
  IconPhoto,
} from "@tabler/icons-react";
import { useRequireAdmin } from "../utils/adminCheck";
import { getCurrentAdmin, setCurrentAdmin } from "../utils/auth";

interface LocationRow {
  id: number;
  companyId: number;
  title: string;
  address: string;
  postalCodes: string;
  country: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
}

interface ImageItem {
  file: File;
  previewUrl: string;
}

export default function CompanyCreate() {
  const navigate = useNavigate();
  const admin = useRequireAdmin();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");

  const [locations, setLocations] = useState<LocationRow[]>([
    {
      id: 0,
      companyId: 0,
      title: "Branch 1",
      address: "",
      postalCodes: "",
      country: "",
      latitude: 0,
      longitude: 0,
      createdAt: "",
      updatedAt: "",
    },
  ]);

  const [images, setImages] = useState<ImageItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolvingIndex, setResolvingIndex] = useState<number | null>(null);

  function handleLogoChange(file: File | null) {
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  function handleRemoveLogo() {
    setLogoFile(null);
    setLogoPreview("");
  }

  function updateLocationText(index: number, value: string) {
    setLocations((prev) =>
      prev.map((loc, i) =>
        i === index
          ? { ...loc, address: value, latitude: 0, longitude: 0 }
          : loc
      )
    );
  }

  function addLocation() {
    setLocations((prev) => [
      ...prev,
      {
        id: 0,
        companyId: 0,
        title: `Branch ${prev.length + 1}`,
        address: "",
        postalCodes: "",
        country: "",
        latitude: 0,
        longitude: 0,
        createdAt: "",
        updatedAt: "",
      },
    ]);
  }

  function removeLocation(index: number) {
    setLocations((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.length > 0
        ? filtered
        : [
          {
            id: 0,
            companyId: 0,
            title: "Branch 1",
            address: "",
            postalCodes: "",
            country: "",
            latitude: 0,
            longitude: 0,
            createdAt: "",
            updatedAt: "",
          },
        ];
    });
  }

  function handleImageUpload(files: File[]) {
    if (!files || files.length === 0) return;
    const newItems: ImageItem[] = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setImages((prev) => [...prev, ...newItems]);
  }

  function removeImage(index: number) {
    setImages((prev) => {
      const target = prev[index];
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  async function geocodeOne(
    loc: LocationRow
  ): Promise<{ location: LocationRow; error?: string }> {
    if (!loc.address.trim()) return { location: loc };

    try {
      const res = await fetch(
        `http://localhost:5000/api/geocode?address=${encodeURIComponent(
          loc.address
        )}`
      );
      if (!res.ok) {
        const data = await res.json();
        return {
          location: loc,
          error: data.error || `Could not resolve location: "${loc.address}"`,
        };
      }
      const result = await res.json();
      return {
        location: {
          ...loc,
          address: result.displayName,
          latitude: result.latitude,
          longitude: result.longitude,
          postalCodes: result.postalCode || "",
          country: result.country || "",
        },
      };
    } catch {
      return {
        location: loc,
        error: `Something went wrong looking up: "${loc.address}"`,
      };
    }
  }

  async function handleResolveAddress(index: number) {
    const loc = locations[index];
    if (!loc || !loc.address.trim()) return;
    setResolvingIndex(index);
    try {
      const res = await geocodeOne(loc);
      if (res.location) {
        setLocations((prev) =>
          prev.map((item, i) => (i === index ? res.location : item))
        );
      }
      if (res.error) {
        setError(res.error);
      }
    } finally {
      setResolvingIndex(null);
    }
  }

  async function handleCreate() {
    setError(null);

    if (!name.trim()) {
      setError("Company name is required.");
      return;
    }

    setSaving(true);
    try {
      // 1. Geocode locations with address
      const nonEmptyLocations = locations.filter((loc) => loc.address.trim() !== "");
      const results = await Promise.all(nonEmptyLocations.map(geocodeOne));

      const geocodeErrors = results.filter((r) => r.error);
      if (geocodeErrors.length > 0) {
        setError(geocodeErrors.map((r) => r.error).join("\n"));
        setSaving(false);
        return;
      }

      const resolvedLocations = results.map((r, i) => ({
        ...r.location,
        title: `Branch ${i + 1}`,
      }));

      // 2. Submit company creation
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("phoneNumber", phone.trim());
      formData.append("locations", JSON.stringify(resolvedLocations));

      if (admin?.id) {
        formData.append("adminId", String(admin.id));
      }

      if (logoFile) {
        formData.append("companyLogo", logoFile);
      }

      const res = await fetch("http://localhost:5000/api/companies", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to create company.");
      }

      const newCompany = await res.json();
      const newCompanyId = newCompany.id;

      // 3. Upload images if any selected
      if (images.length > 0 && newCompanyId) {
        const imagesFormData = new FormData();
        images.forEach((img) => {
          imagesFormData.append("images", img.file);
        });

        const imgRes = await fetch(
          `http://localhost:5000/api/companies/${newCompanyId}/images`,
          {
            method: "POST",
            body: imagesFormData,
          }
        );

        if (!imgRes.ok) {
          console.warn("Some company images failed to upload.");
        }
      }

      // 4. Update local admin session if linked
      const current = getCurrentAdmin();
      if (current) {
        setCurrentAdmin({
          ...current,
          companyId: newCompanyId,
        });
      }

      navigate("/admin/company-profile");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong creating the company."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Container size="md" py="xl">
      <Group justify="space-between" align="center" mb="lg">
        <Group>
          <Button
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={18} />}
            onClick={() => navigate(-1)}
          >
            Back
          </Button>
          <Title order={3}>Create Company Profile</Title>
        </Group>
      </Group>

      {error && (
        <Alert
          icon={<IconAlertCircle size={16} />}
          color="red"
          title="Validation Error"
          mb="lg"
          withCloseButton
          onClose={() => setError(null)}
        >
          {error}
        </Alert>
      )}

      <Paper shadow="sm" radius="md" withBorder p="xl">
        <Stack gap="lg">
          {/* Logo Section */}
          <Box>
            <Text fw={600} size="sm" mb="xs">
              Company Logo
            </Text>
            <Group align="center" gap="md">
              <Avatar
                src={logoPreview || undefined}
                radius="md"
                size={80}
                color="green"
              >
                {!logoPreview && <IconBuilding size={36} />}
              </Avatar>
              <Stack gap="xs">
                <Group gap="xs">
                  <FileButton
                    onChange={handleLogoChange}
                    accept="image/png,image/jpeg,image/webp"
                  >
                    {(props) => (
                      <Button
                        variant="default"
                        size="sm"
                        leftSection={<IconUpload size={16} />}
                        {...props}
                      >
                        {logoPreview ? "Change Logo" : "Upload Logo"}
                      </Button>
                    )}
                  </FileButton>
                  {logoPreview && (
                    <Button
                      variant="subtle"
                      color="red"
                      size="sm"
                      onClick={handleRemoveLogo}
                    >
                      Remove
                    </Button>
                  )}
                </Group>
                <Text size="xs" c="dimmed">
                  PNG, JPG, or WEBP up to 5MB.
                </Text>
              </Stack>
            </Group>
          </Box>

          <Divider />

          {/* Basic Info */}
          <TextInput
            label="Company Name"
            placeholder="e.g. Apex Global Solutions"
            required
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
          />

          <TextInput
            label="Company Phone Number"
            placeholder="e.g. 09-123456789 or +95 9 123 456 789"
            value={phone}
            onChange={(e) => setPhone(e.currentTarget.value)}
          />

          <Divider label="Company Locations" labelPosition="left" />

          {/* Locations */}
          <Stack gap="md">
            {locations.map((loc, i) => (
              <Paper
                key={i}
                withBorder
                p="sm"
                radius="sm"
                style={{ backgroundColor: "var(--mantine-color-gray-0)" }}
              >
                <Stack gap={6}>
                  <Group justify="space-between">
                    <Group gap="xs">
                      <IconMapPin size={16} color="#16A34A" />
                      <Text size="sm" fw={600}>
                        Branch {i + 1}
                      </Text>
                    </Group>
                    {locations.length > 1 && (
                      <ActionIcon
                        color="red"
                        variant="subtle"
                        size="sm"
                        onClick={() => removeLocation(i)}
                        title="Remove location"
                      >
                        <IconX size={16} />
                      </ActionIcon>
                    )}
                  </Group>

                  <TextInput
                    placeholder="e.g. Yangon, or Yangon, Myanmar"
                    value={loc.address}
                    onChange={(e) => updateLocationText(i, e.currentTarget.value)}
                    onBlur={() => {
                      if (loc.address.trim() && (Number(loc.latitude) === 0 || Number(loc.longitude) === 0)) {
                        handleResolveAddress(i);
                      }
                    }}
                  />

                  <Group gap="md" align="center">
                    <Text size="xs" c={Number(loc.latitude) !== 0 ? "teal" : "dimmed"}>
                      Latitude: {Number(loc.latitude) !== 0 ? loc.latitude : "Not set"}
                    </Text>
                    <Text size="xs" c={Number(loc.longitude) !== 0 ? "teal" : "dimmed"}>
                      Longitude: {Number(loc.longitude) !== 0 ? loc.longitude : "Not set"}
                    </Text>
                    {loc.address.trim() && (
                      <Button
                        size="compact-xs"
                        variant="subtle"
                        color="blue"
                        loading={resolvingIndex === i}
                        onClick={() => handleResolveAddress(i)}
                      >
                        {Number(loc.latitude) !== 0 ? "Re-check Coordinates" : "Check Coordinates"}
                      </Button>
                    )}
                  </Group>
                </Stack>
              </Paper>
            ))}

            <Button
              variant="subtle"
              color="green"
              leftSection={<IconPlus size={16} />}
              onClick={addLocation}
              style={{ alignSelf: "flex-start" }}
            >
              Add Location
            </Button>
          </Stack>

          <Divider label="Company Images" labelPosition="left" />

          {/* Images */}
          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
            {images.map((img, index) => (
              <Paper
                key={index}
                withBorder
                radius="md"
                style={{
                  position: "relative",
                  aspectRatio: "1/1",
                  overflow: "hidden",
                }}
              >
                <img
                  src={img.previewUrl}
                  alt={`Upload preview ${index + 1}`}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
                <ActionIcon
                  size="sm"
                  variant="filled"
                  color="dark"
                  style={{ position: "absolute", top: 4, right: 4 }}
                  onClick={() => removeImage(index)}
                  title="Remove image"
                >
                  <IconX size={14} />
                </ActionIcon>
              </Paper>
            ))}

            <FileButton
              onChange={handleImageUpload}
              accept="image/png,image/jpeg,image/webp"
              multiple
            >
              {(props) => (
                <Paper
                  {...props}
                  withBorder
                  radius="md"
                  style={{
                    aspectRatio: "1/1",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    borderStyle: "dashed",
                    borderColor: "var(--mantine-color-gray-4)",
                    backgroundColor: "var(--mantine-color-gray-0)",
                  }}
                >
                  <IconUpload size={24} color="#64748B" />
                  <Text size="xs" c="dimmed" mt={4}>
                    Add Photos
                  </Text>
                </Paper>
              )}
            </FileButton>
          </SimpleGrid>

          {/* Actions */}
          <Group justify="flex-end" mt="xl">
            <Button
              variant="default"
              onClick={() => navigate(-1)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              color="green"
              onClick={handleCreate}
              loading={saving}
            >
              Create Company
            </Button>
          </Group>
        </Stack>
      </Paper>
    </Container>
  );
}
