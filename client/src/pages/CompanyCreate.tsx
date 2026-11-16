import { useState, useEffect } from "react";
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
  IconAlertCircle,
  IconBuilding,
  IconMapPin,
} from "@tabler/icons-react";
import { useRequireAdmin } from "../utils/adminCheck";
import { getCurrentAdmin, setCurrentAdmin, clearCurrentAdmin } from "../utils/auth";
import { getCompanyById, isCompanyProfileComplete } from "../services/companyService";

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

interface ImageItem {
  file: File;
  previewUrl: string;
}

interface ExistingCompanyRow {
  name?: string;
  prefix?: string;
}

const PREFIX_MIN_LENGTH = 2;
const PREFIX_MAX_LENGTH = 5;

function blankLocation(index: number): LocationRow {
  return {
    id: 0,
    companyId: 0,
    title: `Branch ${index + 1}`,
    displayAddress: "",
    address: undefined,
    postalCodes: "",
    country: "",
    latitude: 0,
    longitude: 0,
    createdAt: "",
    updatedAt: "",
  };
}

export default function CompanyCreate() {
  const navigate = useNavigate();
  const admin = useRequireAdmin();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [prefix, setPrefix] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [existingCompanies, setExistingCompanies] = useState<string[]>([]);
  const [existingPrefixes, setExistingPrefixes] = useState<string[]>([]);

  useEffect(() => {
    if (admin && admin.companyId && Number(admin.companyId) > 0) {
      getCompanyById(admin.companyId)
        .then((comp) => {
          if (isCompanyProfileComplete(comp)) {
            navigate("/admin/company-profile", { replace: true });
          }
        })
        .catch(() => {});
    }
  }, [admin, navigate]);

  useEffect(() => {
    fetch("http://localhost:5000/api/companies")
      .then((res) => res.json())
      .then((data: ExistingCompanyRow[]) => {
        if (Array.isArray(data)) {
          setExistingCompanies(
            data
              .map((c) => (c.name || "").trim().toLowerCase())
              .filter(Boolean)
          );
          setExistingPrefixes(
            data
              .map((c) => (c.prefix || "").trim().toLowerCase())
              .filter(Boolean)
          );
        }
      })
      .catch(() => {});
  }, []);

  const [locations, setLocations] = useState<LocationRow[]>([blankLocation(0)]);

  const [images, setImages] = useState<ImageItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [resolvingIndex, setResolvingIndex] = useState<number | null>(null);
  const [prefixError, setPrefixError] = useState<string | null>(null);

  function validatePrefixValue(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) {
      return "Company prefix is required!";
    }

    if (trimmed.length < PREFIX_MIN_LENGTH || trimmed.length > PREFIX_MAX_LENGTH) {
      return `Company prefix must be between ${PREFIX_MIN_LENGTH} and ${PREFIX_MAX_LENGTH} characters.`;
    }
    if (existingPrefixes.includes(trimmed.toLowerCase())) {
      return "Company prefix is already in use.";
    }
    return null;
  }

  function handleLogoChange(file: File | null) {
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  function handleRemoveLogo() {
    setLogoFile(null);
    setLogoPreview("");
  }

  // Editing the typed address invalidates any prior geocode result — admin
  // needs to re-resolve (optionally) before the resolved-address box fills again.
  function updateLocationText(index: number, value: string) {
    setLocations((prev) =>
      prev.map((loc, i) =>
        i === index
          ? { ...loc, displayAddress: value, address: undefined, latitude: 0, longitude: 0 }
          : loc
      )
    );
  }

  function addLocation() {
    setLocations((prev) => [...prev, blankLocation(prev.length)]);
  }

  function removeLocation(index: number) {
    setLocations((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.length > 0 ? filtered : [blankLocation(0)];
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

  function handleCancel() {
    clearCurrentAdmin();
    navigate("/login");
  }

  // Resolves the admin's typed text against the geocoder. Purely additive —
  // never writes back into displayAddress, only into address/lat/lng/etc.
  async function geocodeOne(
    loc: LocationRow
  ): Promise<{ location: LocationRow; error?: string }> {
    if (!loc.displayAddress.trim()) return { location: loc };

    try {
      const res = await fetch(
        `http://localhost:5000/api/geocode?address=${encodeURIComponent(
          loc.displayAddress
        )}`
      );
      if (!res.ok) {
        const data = await res.json();
        return {
          location: loc,
          error: data.error || `Could not resolve location: "${loc.displayAddress}"`,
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
        error: `Something went wrong looking up: "${loc.displayAddress}"`,
      };
    }
  }

  async function handleResolveAddress(index: number) {
    const loc = locations[index];
    if (!loc || !loc.displayAddress.trim()) return;
    setResolvingIndex(index);
    try {
      const res = await geocodeOne(loc);
      if (res.location) {
        setLocations((prev) =>
          prev.map((item, i) => (i === index ? res.location : item))
        );
      }
      // Geocode failures are non-fatal here — displayAddress is still saved either way.
      if (res.error) {
        console.warn(res.error);
      }
    } finally {
      setResolvingIndex(null);
    }
  }

  async function handleCreate() {
    setError(null);
    setNameError(null);
    setPhoneError(null);
    setLocationError(null);
    setPrefixError(null);

    let hasValidationError = false;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError("Company name is required.");
      hasValidationError = true;
    } else if (existingCompanies.includes(trimmedName.toLowerCase())) {
      setNameError("Company name already exists.");
      hasValidationError = true;
    }

    if (!phone.trim()) {
      setPhoneError("Company phone number is required.");
      hasValidationError = true;
    }

    const trimmedPrefix = prefix.trim();
    const prefixValidationMsg = validatePrefixValue(trimmedPrefix);
    if (prefixValidationMsg) {
      setPrefixError(prefixValidationMsg);
      hasValidationError = true;
    }

    const hasValidLocation = locations.some((loc) => loc.displayAddress.trim() !== "");
    if (!hasValidLocation) {
      setLocationError("Company location is required.");
      hasValidationError = true;
    }

    if (hasValidationError) {
      return;
    }

    setSaving(true);
    try {
      // 1. Try to geocode locations that have text — best-effort, never blocks creation.
      // A location whose geocode fails still saves fine, since displayAddress is what matters.
      const nonEmptyLocations = locations.filter((loc) => loc.displayAddress.trim() !== "");
      const results = await Promise.all(nonEmptyLocations.map(geocodeOne));

      const geocodeWarnings = results.filter((r) => r.error).map((r) => r.error);
      if (geocodeWarnings.length > 0) {
        console.warn("Some locations could not be geocoded:", geocodeWarnings.join("; "));
      }

      const resolvedLocations = results.map((r, i) => ({
        ...r.location,
        title: `Branch ${i + 1}`,
      }));

      // 2. Submit company creation
      const formData = new FormData();
      formData.append("name", trimmedName);
      formData.append("companyPhone", phone.trim());
      formData.append("locations", JSON.stringify(resolvedLocations));
      formData.append("prefix", trimmedPrefix);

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
        const msg = data.message || "Failed to create company.";
        if (msg.toLowerCase().includes("company name") || msg.toLowerCase().includes("already exists")) {
          setNameError(msg);
        }
        throw new Error(msg);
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
      <Title order={3} ta="left" mb="md">
        Create Company Profile
      </Title>

      <Alert
        icon={<IconAlertCircle size={22} />}
        color="yellow"
        variant="light"
        radius="md"
        mb="lg"
        styles={{
          root: {
            border: "1px solid var(--mantine-color-yellow-4)",
            backgroundColor: "#FEFCE8",
            padding: "14px 18px",
          },
          message: {
            color: "#92400E",
          },
        }}
      >
        <Text size="sm" fw={600} style={{ color: "#92400E", lineHeight: 1.5 }} ta="left">
          To access the Admin Dashboard, you need to create a company profile first.
        </Text>
        <Text size="sm" fw={500} style={{ color: "#92400E", lineHeight: 1.5 }} ta="left">
          Please create your company profile completed to continue. Company Name, Phone Number, and Location are required.
        </Text>
      </Alert>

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
            label={
              <Text component="span" fw={600} size="sm">
                Company Name <Text component="span" c="red" inherit>*</Text>
              </Text>
            }
            placeholder="e.g. Apex Global Solutions"
            value={name}
            onChange={(e) => {
              setName(e.currentTarget.value);
              if (nameError) setNameError(null);
            }}
            onBlur={() => {
              const trimmed = name.trim();
              if (trimmed && existingCompanies.includes(trimmed.toLowerCase())) {
                setNameError("Company name already exists.");
              }
            }}
            error={nameError}
          />

          <TextInput
            label={
              <Text component="span" fw={600} size="sm">
                Company Prefix <Text component="span" c="red" inherit>*</Text>
              </Text>
            }
            placeholder="e.g. APL"
            description={`${PREFIX_MIN_LENGTH}-${PREFIX_MAX_LENGTH} characters, must be unique`}
            value={prefix}
            onChange={(e) => {
              setPrefix(e.currentTarget.value);
              if (prefixError) setPrefixError(null);
            }}
            onBlur={() => {
              const msg = validatePrefixValue(prefix);
              if (msg) setPrefixError(msg);
            }}
            error={prefixError}
          />

          <TextInput
            label={
              <Text component="span" fw={600} size="sm">
                Company Phone Number <Text component="span" c="red" inherit>*</Text>
              </Text>
            }
            placeholder="e.g. 09-123456789 or +95 9 123 456 789"
            value={phone}
            onChange={(e) => {
              setPhone(e.currentTarget.value);
              if (phoneError) setPhoneError(null);
            }}
            error={phoneError}
          />

          <Divider />

          {/* Locations */}
          <Box>
            <Text fw={600} size="sm" mb="xs">
              Company Locations <Text component="span" c="red" inherit>*</Text>
            </Text>
            <Stack gap="md" mt="xs">
              {locations.map((loc, i) => {
                const isResolved = Boolean(loc.address) && Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0;
                return (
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
                        label="Address"
                        placeholder="e.g. Yangon, or Yangon, Myanmar"
                        value={loc.displayAddress}
                        onChange={(e) => {
                          updateLocationText(i, e.currentTarget.value);
                          if (locationError) setLocationError(null);
                        }}
                        error={i === 0 ? locationError : undefined}
                      />

                      <TextInput
                        label="Resolved Address (from map lookup)"
                        placeholder="Not yet resolved"
                        value={
                          isResolved
                            ? `${loc.address} (Lat ${loc.latitude}, Lng ${loc.longitude})`
                            : ""
                        }
                        disabled
                      />

                      {loc.displayAddress.trim() && (
                        <Group gap="md" align="center">
                          <Button
                            size="compact-xs"
                            variant="subtle"
                            color="green"
                            loading={resolvingIndex === i}
                            onClick={() => handleResolveAddress(i)}
                          >
                            {isResolved ? "Re-check Coordinates" : "Check Coordinates (optional)"}
                          </Button>
                        </Group>
                      )}
                    </Stack>
                  </Paper>
                );
              })}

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
          </Box>

          <Divider />

          {/* Images */}
          <Box>
            <Text fw={600} size="sm" mb="xs">
              Company Images
            </Text>
            <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm" mt="xs">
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
          </Box>

          <Text c="red" ta="center" fw={700} size="sm" mt="xl" style={{ letterSpacing: "0.2px" }}>
            ***If your company profile has not been completed, click cancel will log you out.***
          </Text>

          <Group justify="flex-end" mt="xs">
            <Button
              variant="default"
              onClick={handleCancel}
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