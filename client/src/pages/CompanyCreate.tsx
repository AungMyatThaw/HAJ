import { useState, useEffect, useRef } from "react";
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
  Modal,
} from "@mantine/core";
import {
  IconX,
  IconPlus,
  IconUpload,
  IconAlertCircle,
  IconBuilding,
  IconMapPin,
} from "@tabler/icons-react";
import LocationPicker from "../components/LocationPicker";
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

function langForPin(latitude: number, longitude: number): "ja" | "en" {
  const inJapan = latitude >= 24 && latitude <= 46 && longitude >= 122 && longitude <= 154;
  return inJapan ? "ja" : "en";
}

function hasCoordinates(loc: LocationRow): boolean {
  return Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0;
}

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
  const [suggestingIndex, setSuggestingIndex] = useState<number | null>(null);
  const [replaceSuggestion, setReplaceSuggestion] = useState<{
    index: number;
    current: string;
    suggestion: string;
  } | null>(null);
  const [prefixError, setPrefixError] = useState<string | null>(null);
  const suggestionRequestId = useRef(0);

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
          ? { ...loc, displayAddress: value, address: undefined, postalCodes: "", country: "", latitude: 0, longitude: 0 }
          : loc
      )
    );
  }

  // Accepting a map suggestion must NOT clear the pin that produced it.
  function useSuggestionAsAddress(index: number, value: string) {
    setLocations((prev) =>
      prev.map((loc, i) => (i === index ? { ...loc, displayAddress: value } : loc))
    );
    if (locationError) setLocationError(null);
  }

  function handleUseSuggestion(index: number) {
    const loc = locations[index];
    const suggestion = loc?.address || "";
    if (!suggestion) return;

    // Same behaviour as the company profile modal: ask before overwriting
    // an address the admin typed by hand.
    if (loc.displayAddress.trim()) {
      setReplaceSuggestion({ index, current: loc.displayAddress, suggestion });
      return;
    }

    useSuggestionAsAddress(index, suggestion);
  }

  function confirmReplaceSuggestion() {
    if (!replaceSuggestion) return;
    useSuggestionAsAddress(replaceSuggestion.index, replaceSuggestion.suggestion);
    setReplaceSuggestion(null);
  }

  function updateLocationFromMap(index: number, latitude: number, longitude: number) {
    setLocations((prev) =>
      prev.map((loc, i) =>
        i === index
          ? { ...loc, latitude, longitude, address: undefined, postalCodes: "", country: "" }
          : loc
      )
    );
    void fetchAddressSuggestion(index, latitude, longitude);
  }

  // Coordinates from the map go back through the server's reverse geocoder.
  async function fetchAddressSuggestion(index: number, latitude: number, longitude: number) {
    const requestId = ++suggestionRequestId.current;
    setSuggestingIndex(index);
    try {
      const lang = langForPin(latitude, longitude);
      const res = await fetch(
        `http://localhost:5000/api/geocode/reverse?lat=${latitude}&lng=${longitude}&lang=${lang}`
      );
      if (!res.ok) return;
      const result = await res.json();
      if (requestId !== suggestionRequestId.current) return;

      const text = typeof result.displayName === "string" ? result.displayName : "";
      if (!text) return;

      setLocations((prev) =>
        prev.map((loc, i) =>
          i === index && loc.latitude === latitude && loc.longitude === longitude
            ? {
                ...loc,
                address: text,
                postalCodes: result.postalCode || "",
                country: result.country || "",
              }
            : loc
        )
      );
    } catch {
      // Geocoding is optional — a pin without a suggestion is still usable.
    } finally {
      if (requestId === suggestionRequestId.current) setSuggestingIndex(null);
    }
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
      // A pin placed on the map is authoritative — don't let forward geocoding
      // of the display text silently replace those coordinates on submit.
      const results = await Promise.all(
        nonEmptyLocations.map((loc) =>
          hasCoordinates(loc)
            ? Promise.resolve({ location: loc, error: undefined })
            : geocodeOne(loc)
        )
      );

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
                const hasPin = hasCoordinates(loc);
                const isResolved = Boolean(loc.address) && hasPin;
                const showSuggestion = hasPin && !!loc.address && loc.address !== loc.displayAddress;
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
                        description="Include building name, floor, and room details."
                        placeholder="e.g. Yangon, or Yangon, Myanmar"
                        value={loc.displayAddress}
                        onChange={(e) => {
                          updateLocationText(i, e.currentTarget.value);
                          if (locationError) setLocationError(null);
                        }}
                        error={i === 0 ? locationError : undefined}
                      />

                      <Stack gap="xs">
                        <Text size="xs" fw={600} c="dark.3">
                          Pin Location on Map (Optional)
                        </Text>
                        <LocationPicker
                          latitude={Number(loc.latitude) || 16.8409}
                          longitude={Number(loc.longitude) || 96.1735}
                          onLocationChange={(latitude, longitude) => {
                            updateLocationFromMap(i, latitude, longitude);
                          }}
                        />
                      </Stack>

                      <TextInput
                        label="Coordinates / Pin"
                        placeholder="Click map above to set pin"
                        value={
                          hasPin
                            ? `${Number(loc.latitude).toFixed(6)}, ${Number(loc.longitude).toFixed(6)}`
                            : ""
                        }
                        disabled
                        size="xs"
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

                      {hasPin && suggestingIndex === i && (
                        <Text size="xs" c="dimmed">Looking up address suggestion...</Text>
                      )}

                      {showSuggestion && suggestingIndex !== i && (
                        <Group
                          gap="xs"
                          wrap="nowrap"
                          align="flex-start"
                          bg="green.0"
                          p={8}
                          style={{ borderRadius: 6 }}
                        >
                          <Text size="xs" c="dark.7" style={{ flex: 1 }}>
                            Suggested: <strong>{loc.address}</strong>
                          </Text>
                          <Button
                            size="compact-xs"
                            color="green"
                            variant="light"
                            onClick={() => handleUseSuggestion(i)}
                          >
                            Use this
                          </Button>
                        </Group>
                      )}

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

      <Modal
        opened={!!replaceSuggestion}
        onClose={() => setReplaceSuggestion(null)}
        title="Replace address?"
        centered
      >
        <Text size="sm">
          You already entered an address. Replace it with the address suggested from the map pin?
        </Text>
        {replaceSuggestion && (
          <Stack gap="xs" mt="sm">
            <Text size="xs" c="dimmed">Current: {replaceSuggestion.current}</Text>
            <Text size="xs" c="dark.7">Suggested: <strong>{replaceSuggestion.suggestion}</strong></Text>
          </Stack>
        )}
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setReplaceSuggestion(null)}>
            Cancel
          </Button>
          <Button color="green" onClick={confirmReplaceSuggestion}>
            Use suggested address
          </Button>
        </Group>
      </Modal>
    </Container>
  );
}