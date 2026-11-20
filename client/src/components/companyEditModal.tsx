import { useState, useEffect, useRef } from "react";
import {
  Modal,
  TextInput,
  Avatar,
  Group,
  Button,
  Stack,
  Text,
  ActionIcon,
  SimpleGrid,
  Paper,
  FileButton,
  Divider,
  Tooltip,
  Box,
} from "@mantine/core";
import {
  IconX,
  IconPlus,
  IconUpload,
  IconCheck,
  IconBuilding,
  IconMapPin,
  IconPhoto,
  IconPhone,
  IconTrash,
} from "@tabler/icons-react";
import LocationPicker from "../components/LocationPicker";
import RichTextarea from "./RichTextarea";
import "./companyEditModal.css";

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

interface Props {
  opened: boolean;
  onClose: () => void;
  company: CompanyDetail;
  onSaved: (updated: CompanyDetail) => void;
}

const API_HOST = "http://localhost:5000";

const MAX_COMPANY_IMAGES = 20;

function fullUrl(p?: string): string {
  if (!p) return "";
  return p.startsWith("http") || p.startsWith("blob:") ? p : `${API_HOST}${p}`;
}

function withCacheBuster(p?: string): string | undefined {
  if (!p) return p;
  return `${p.split("?")[0]}?t=${Date.now()}`;
}

function langForPin(latitude: number, longitude: number): "ja" | "en" {
  const inJapan = latitude >= 24 && latitude <= 46 && longitude >= 122 && longitude <= 154;
  return inJapan ? "ja" : "en";
}

export default function CompanyEditModal({ opened, onClose, company, onSaved }: Props) {
  const [name, setName] = useState(company.name);
  const [phone, setPhone] = useState(company.companyPhone || "");
  const [description, setDescription] = useState(company.description || "");
  const [editorKey, setEditorKey] = useState(0);
  const [logoPreview, setLogoPreview] = useState(fullUrl(company.logo));
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [locations, setLocations] = useState<LocationRow[]>(company.locations || []);
  const [images, setImages] = useState<string[]>(company.images || []);
  const [saving, setSaving] = useState(false);
  const [savingLocationIndex, setSavingLocationIndex] = useState<number | null>(null);
  const [deletingLocationId, setDeletingLocationId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [unsavedDraftWarning, setUnsavedDraftWarning] = useState<{ index: number; address: string } | null>(null);
  const [suggestingIndex, setSuggestingIndex] = useState<number | null>(null);
  const [highlightedLocationId, setHighlightedLocationId] = useState<number | null>(null);
  // A map suggestion is kept only in client state. If the admin already typed
  // an address, ask before overwriting it with the suggested text.
  const [replaceSuggestion, setReplaceSuggestion] = useState<{
    index: number;
    current: string;
    suggestion: string;
  } | null>(null);

  const suggestionRequestId = useRef(0);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
    };
  }, []);

  useEffect(() => {
    if (opened && company) {
      setName(company.name || "");
      setPhone(company.companyPhone || "");
      setDescription(company.description || "");
      setEditorKey((k) => k + 1);
      setLogoPreview(fullUrl(company.logo));
      setLogoFile(null);
      setLocations(Array.isArray(company.locations) ? company.locations : []);
      setImages(Array.isArray(company.images) ? company.images : []);
    }
  }, [opened, company]);

  function updateLocationText(index: number, value: string) {
    setLocations((prev) =>
      prev.map((loc, i) => (i === index ? { ...loc, displayAddress: value } : loc))
    );
  }

  function handleUseSuggestion(index: number) {
    const loc = locations[index];
    if (!loc) return;
    const suggestion = loc.address || "";
    if (!suggestion) return;

    if (loc.displayAddress.trim()) {
      setReplaceSuggestion({
        index,
        current: loc.displayAddress,
        suggestion,
      });
      return;
    }

    updateLocationText(index, suggestion);
  }

  function confirmReplaceSuggestion() {
    if (!replaceSuggestion) return;
    updateLocationText(replaceSuggestion.index, replaceSuggestion.suggestion);
    setReplaceSuggestion(null);
  }

  function updateLocationFromMap(index: number, latitude: number, longitude: number) {
    setLocations((prev) =>
      prev.map((loc, i) =>
        i === index ? { ...loc, latitude, longitude, address: undefined } : loc
      )
    );
    fetchAddressSuggestion(index, latitude, longitude);
  }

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
            ? { ...loc, address: text }
            : loc
        )
      );
    } catch {
      // ignore
    } finally {
      if (requestId === suggestionRequestId.current) setSuggestingIndex(null);
    }
  }

  function addLocation() {
    setLocations((prev) => [
      ...prev,
      {
        id: 0,
        companyId: company.id,
        title: "",
        displayAddress: "",
        address: undefined,
        postalCodes: "",
        country: "",
        latitude: 0,
        longitude: 0,
        createdAt: "",
        updatedAt: "",
      },
    ]);
  }

  async function removeLocation(index: number) {
    const loc = locations[index];
    if (!loc) return;

    if (loc.id === 0) {
      setLocations((prev) => prev.filter((_, i) => i !== index));
      return;
    }

    setDeletingLocationId(loc.id);
    try {
      const res = await fetch(
        `http://localhost:5000/api/companies/${company.id}/locations/${loc.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setDeleteError(data?.error || "Failed to delete location.");
        return;
      }
      setLocations((prev) => prev.filter((_, i) => i !== index));
    } catch {
      setDeleteError("Something went wrong deleting that location. Please try again.");
    } finally {
      setDeletingLocationId(null);
    }
  }

  async function handleImageUpload(file: File | null) {
    if (!file) return;
    if (images.length >= MAX_COMPANY_IMAGES) {
      alert(`A company can have at most ${MAX_COMPANY_IMAGES} photos. Remove one before adding another.`);
      return;
    }
    const formData = new FormData();
    formData.append("images", file);
    try {
      const res = await fetch(`http://localhost:5000/api/companies/${company.id}/images`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        alert(errBody?.error || "Failed to upload image.");
        return;
      }
      const updatedCompany = await res.json();
      setImages(updatedCompany.images ?? []);
    } catch {
      alert("Something went wrong uploading that image.");
    }
  }

  async function removeImage(img: string) {
    try {
      const res = await fetch(`http://localhost:5000/api/companies/${company.id}/images`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imagePath: img }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setDeleteError(data?.error || "Failed to delete image.");
        return;
      }
      const updatedCompany = await res.json();
      setImages(updatedCompany.images ?? []);
    } catch {
      setDeleteError("Something went wrong deleting that image. Please try again.");
    }
  }

  function handleLogoChange(file: File | null) {
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function handleSaveLocation(index: number): Promise<LocationRow | null> {
    const loc = locations[index];
    if (!loc || loc.id !== 0) return null;
    if (!loc.displayAddress.trim()) {
      alert("Enter an address before saving this location.");
      return null;
    }

    setSavingLocationIndex(index);
    try {
      const res = await fetch(`http://localhost:5000/api/companies/${company.id}/locations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: loc.title || "",
          displayAddress: loc.displayAddress,
          postalCodes: loc.postalCodes,
          country: loc.country,
          latitude: loc.latitude || undefined,
          longitude: loc.longitude || undefined,
        }),
      });

      if (!res.ok) {
        alert("Failed to save location.");
        return null;
      }

      const saved: LocationRow = await res.json();
      setLocations((prev) => prev.map((item, i) => (i === index ? saved : item)));

      // Briefly highlight the card that was just created.
      setHighlightedLocationId(saved.id);
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(() => setHighlightedLocationId(null), 2400);

      return saved;
    } catch {
      alert("Something went wrong saving that location.");
      return null;
    } finally {
      setSavingLocationIndex(null);
    }
  }

  async function persistEditedLocations(current: LocationRow[]): Promise<LocationRow[] | null> {
    const originals = new Map(company.locations.map((l) => [l.id, l]));
    const edited = current.filter((loc) => {
      if (loc.id === 0) return false;
      const original = originals.get(loc.id);
      return !!original && original.displayAddress !== loc.displayAddress;
    });

    if (edited.length === 0) return current;

    if (edited.some((loc) => !loc.displayAddress.trim())) {
      alert("A saved location can't have an empty address.");
      return null;
    }

    try {
      const results = await Promise.all(
        edited.map(async (loc) => {
          const res = await fetch(
            `http://localhost:5000/api/companies/${company.id}/locations/${loc.id}`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ displayAddress: loc.displayAddress }),
            }
          );
          if (!res.ok) throw new Error("update failed");
          const updatedRow: LocationRow = await res.json();
          return updatedRow;
        })
      );

      const updatedById = new Map(results.map((row) => [row.id, row]));
      const merged = current.map((loc) => updatedById.get(loc.id) ?? loc);
      setLocations(merged);
      return merged;
    } catch {
      alert("Failed to update one or more location addresses.");
      return null;
    }
  }

  function handleSaveClick() {
    const draftIndex = locations.findIndex((loc) => loc.id === 0 && loc.displayAddress.trim());
    if (draftIndex !== -1) {
      setUnsavedDraftWarning({ index: draftIndex, address: locations[draftIndex].displayAddress });
      return;
    }
    handleSave();
  }

  async function handleSave(overrideLocations?: LocationRow[]) {
    setSaving(true);
    try {
      const withUpdates = await persistEditedLocations(overrideLocations ?? locations);
      if (!withUpdates) return;

      const formData = new FormData();
      formData.append("name", name);
      formData.append("companyPhone", phone);
      formData.append("description", description);
      if (logoFile) {
        formData.append("companyLogo", logoFile);
      }

      const res = await fetch(`http://localhost:5000/api/companies/${company.id}`, {
        method: "PUT",
        body: formData,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        alert(errBody?.error || "Failed to save company profile.");
        return;
      }

      const updated = await res.json();

      let fresh = updated;
      try {
        const freshRes = await fetch(`http://localhost:5000/api/companies/${company.id}`);
        if (freshRes.ok) fresh = await freshRes.json();
      } catch {
        // fallback
      }

      const persistedLocations = withUpdates.filter((loc) => loc.id !== 0);
      onSaved({
        ...fresh,
        logo: withCacheBuster(fresh.logo),
        locations: persistedLocations,
        images,
      });
      onClose();
    } catch {
      alert("Something went wrong saving the company profile.");
    } finally {
      setSaving(false);
    }
  }

  async function discardDraftAndSave() {
    if (!unsavedDraftWarning) return;
    const remaining = locations.filter((_, i) => i !== unsavedDraftWarning.index);
    setLocations(remaining);
    setUnsavedDraftWarning(null);
    await handleSave(remaining);
  }

  async function saveDraftThenSaveChanges() {
    if (!unsavedDraftWarning) return;
    const index = unsavedDraftWarning.index;
    setUnsavedDraftWarning(null);
    const saved = await handleSaveLocation(index);
    if (!saved) return;
    const mergedLocations = locations.map((loc, i) => (i === index ? saved : loc));
    await handleSave(mergedLocations);
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <IconBuilding size={20} color="#16A34A" />
          <Text fw={700} size="lg" c="#1E293B">Edit Company Profile</Text>
        </Group>
      }
      size="lg"
      centered
      styles={{
        content: { overflow: "hidden", borderRadius: 12 },
        header: { borderBottom: "1px solid #E2E8F0", paddingBottom: 16, marginBottom: 16 },
        body: { overflowY: "auto", maxHeight: "calc(100vh - 160px)", paddingBottom: 24 },
      }}
    >
      <Stack gap="xl">
        {/* ── Logo & General Info ─────────────────────────── */}
        <Paper withBorder p="md" radius="md" bg="gray.0" style={{ borderColor: "#E2E8F0" }}>
          <Stack gap="md">
            <Text size="sm" fw={700} c="#0F172A">Company Branding & Contact</Text>
            <Group align="center" gap="md">
              <Avatar
                src={logoPreview || undefined}
                radius="md"
                size={72}
                color="green"
                variant="light"
                style={{ border: "1px solid #CBD5E1" }}
              >
                {name?.[0]?.toUpperCase() || "C"}
              </Avatar>
              <Stack gap={6}>
                <FileButton onChange={handleLogoChange} accept="image/png,image/jpeg">
                  {(props) => (
                    <Button variant="default" size="xs" radius="md" {...props} leftSection={<IconUpload size={14} />}>
                      Change Logo
                    </Button>
                  )}
                </FileButton>
                <Text size="xs" c="dimmed">PNG or JPEG, recommended 200x200px</Text>
              </Stack>
            </Group>

            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <TextInput
                label="Company Name"
                placeholder="Enter company name"
                value={name}
                onChange={(e) => setName(e.currentTarget.value)}
                radius="md"
              />
              <TextInput
                label="Company Phone Number"
                placeholder="e.g. +95 9..."
                value={phone}
                onChange={(e) => setPhone(e.currentTarget.value)}
                radius="md"
                leftSection={<IconPhone size={14} color="#64748B" />}
              />
            </SimpleGrid>
          </Stack>
        </Paper>

        {/* ── Company Description ─────────────────────────── */}
        <Stack gap="xs">
          <Text size="sm" fw={700} c="#0F172A">Company Description</Text>
          <RichTextarea
            key={editorKey}
            minRows={4}
            placeholder="Tell job seekers about your company culture, mission, and benefits..."
            value={description}
            onChange={setDescription}
          />
        </Stack>

        {/* ── Locations Section ───────────────────────────── */}
        <Stack gap="md">
          <Group justify="space-between" align="center">
            <Group gap="xs">
              <IconMapPin size={18} color="#16A34A" />
              <Text size="sm" fw={700} c="#0F172A">Branch Locations</Text>
            </Group>
            <Button
              type="button"
              variant="light"
              color="green"
              size="xs"
              radius="md"
              leftSection={<IconPlus size={14} />}
              onClick={addLocation}
            >
              Add Location
            </Button>
          </Group>

          <Stack gap="md">
            {locations.map((loc, i) => {
              const isNew = loc.id === 0;
              const hasPin = Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0;
              const isOnlyLocation = locations.length <= 1;
              const showSuggestion =
                isNew && hasPin && !!loc.address && loc.address !== loc.displayAddress;

              return (
                <Paper
                  key={loc.id || `draft-${i}`}
                  className={highlightedLocationId === loc.id ? "location-created-highlight" : undefined}
                  withBorder
                  p="md"
                  radius="md"
                  bg={isNew ? "white" : "gray.0"}
                  style={{ borderColor: isNew ? "#16A34A" : "#E2E8F0", borderWidth: isNew ? 1.5 : 1 }}
                >
                  <Stack gap="sm">
                    <Group justify="space-between" align="center">
                      <Group gap="xs">
                        <Text size="sm" fw={700} c="#0F172A">
                          {loc.title || `Branch ${i + 1}`}
                        </Text>
                        {isNew && (
                          <span style={{ fontSize: "11px", background: "#E6F4EA", color: "#137333", padding: "2px 6px", borderRadius: 4, fontWeight: 600 }}>
                            New Draft
                          </span>
                        )}
                      </Group>
                      <Tooltip label="A company must have at least one location" disabled={!isOnlyLocation}>
                        <ActionIcon
                          color="red"
                          variant="subtle"
                          size="sm"
                          onClick={() => removeLocation(i)}
                          loading={deletingLocationId === loc.id}
                          disabled={isOnlyLocation}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>

                    <TextInput
                      label="Display Address"
                      description="Include building name, floor, and room details."
                      placeholder="e.g. Building 6, Floor 2, Yangon"
                      value={loc.displayAddress}
                      onChange={(e) => updateLocationText(i, e.currentTarget.value)}
                      radius="md"
                    />

                    {isNew && (
                      <Stack gap="xs">
                        <Text size="xs" fw={600} c="dark.3">Pin Location on Map (Optional)</Text>
                        <LocationPicker
                          latitude={Number(loc.latitude) || 16.8409}
                          longitude={Number(loc.longitude) || 96.1735}
                          onLocationChange={(latitude, longitude) => {
                            updateLocationFromMap(i, latitude, longitude);
                          }}
                        />
                      </Stack>
                    )}

                    <TextInput
                      label="Coordinates / Pin"
                      placeholder="Click map above to set pin"
                      value={hasPin ? `${Number(loc.latitude).toFixed(6)}, ${Number(loc.longitude).toFixed(6)}` : ""}
                      disabled
                      radius="md"
                      size="xs"
                    />

                    {isNew && hasPin && suggestingIndex === i && (
                      <Text size="xs" c="dimmed">Looking up address suggestion...</Text>
                    )}

                    {showSuggestion && suggestingIndex !== i && (
                      <Group gap="xs" wrap="nowrap" align="flex-start" bg="green.0" p={8} style={{ borderRadius: 6 }}>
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

                    {isNew && (
                      <Group justify="flex-end" mt={4}>
                        <Button
                          size="xs"
                          variant="light"
                          color="green"
                          radius="md"
                          leftSection={<IconCheck size={14} />}
                          loading={savingLocationIndex === i}
                          onClick={() => handleSaveLocation(i)}
                        >
                          Save Location
                        </Button>
                      </Group>
                    )}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </Stack>

        {/* ── Company Images Gallery ──────────────────────── */}
        <Stack gap="xs">
          <Group justify="space-between" align="center">
            <Group gap="xs">
              <IconPhoto size={18} color="#16A34A" />
              <Text size="sm" fw={700} c="#0F172A">Company Gallery Photos ({images.length}/{MAX_COMPANY_IMAGES})</Text>
            </Group>
          </Group>

          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
            {images.map((img) => (
              <Paper key={img} withBorder radius="md" style={{ position: "relative", aspectRatio: "1/1", overflow: "hidden", borderColor: "#CBD5E1" }}>
                <img src={`http://localhost:5000${img}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <ActionIcon
                  size="sm"
                  variant="filled"
                  color="grey"
                  style={{ position: "absolute", top: 6, right: 6, boxShadow: "0 2px 4px rgba(0,0,0,0.2)" }}
                  onClick={() => removeImage(img)}
                >
                  <IconX size={14} />
                </ActionIcon>
              </Paper>
            ))}
            {images.length < MAX_COMPANY_IMAGES && (
              <FileButton onChange={handleImageUpload} accept="image/png,image/jpeg">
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
                      backgroundColor: "#F8FAFC",
                      borderColor: "#CBD5E1",
                      borderStyle: "dashed",
                    }}
                  >
                    <IconUpload size={22} color="#64748B" />
                    <Text size="xs" c="dimmed" mt={4} fw={500}>Add Photo</Text>
                  </Paper>
                )}
              </FileButton>
            )}
          </SimpleGrid>
        </Stack>

        {/* ── Modal Footer Buttons ────────────────────────── */}
        <Divider color="gray.2" />
        <Group justify="flex-end" gap="sm">
          <Button variant="default" radius="md" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button color="green" radius="md" onClick={handleSaveClick} loading={saving}>
            Save Changes
          </Button>
        </Group>
      </Stack>

      {/* Error Modal */}
      <Modal opened={!!deleteError} onClose={() => setDeleteError(null)} title="Notice" centered size="sm">
        <Stack gap="md">
          <Text size="sm" c="dimmed">{deleteError}</Text>
          <Button color="green" radius="md" fullWidth onClick={() => setDeleteError(null)}>
            Got it
          </Button>
        </Stack>
      </Modal>

      {/* Geocode Suggestion Replace Confirmation */}
      <Modal
        opened={!!replaceSuggestion}
        onClose={() => setReplaceSuggestion(null)}
        title="Replace address?"
        centered
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            This branch already has an address:
          </Text>
          <Paper withBorder p="xs" bg="gray.0">
            <Text size="sm" fw={600} c="dark.7">{replaceSuggestion?.current}</Text>
          </Paper>
          <Text size="sm" c="dimmed">Do you want to replace it with the suggested address?</Text>
          <Paper withBorder p="xs" bg="green.0">
            <Text size="sm" fw={600} c="dark.7">{replaceSuggestion?.suggestion}</Text>
          </Paper>
          <Group justify="flex-end" gap="xs" mt="sm">
            <Button
              variant="default"
              size="xs"
              radius="md"
              onClick={() => setReplaceSuggestion(null)}
            >
              Keep current
            </Button>
            <Button color="green" size="xs" radius="md" onClick={confirmReplaceSuggestion}>
              Replace address
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Unsaved Draft Warning Modal */}
      <Modal opened={!!unsavedDraftWarning} onClose={() => setUnsavedDraftWarning(null)} title="Unsaved Location" centered size="sm">
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            "{unsavedDraftWarning?.address}" has not been saved yet. Would you like to save it before finishing?
          </Text>
          <Group justify="flex-end" gap="xs" mt="sm">
            <Button variant="default" size="xs" radius="md" onClick={() => setUnsavedDraftWarning(null)}>Cancel</Button>
            <Button color="red" variant="light" size="xs" radius="md" onClick={discardDraftAndSave}>Discard & Continue</Button>
            <Button color="green" size="xs" radius="md" onClick={saveDraftThenSaveChanges}>Save Location & Continue</Button>
          </Group>
        </Stack>
      </Modal>
    </Modal>
  );
}