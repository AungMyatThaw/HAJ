import { useState, useEffect, useRef } from "react";
import {
  Modal, TextInput, Avatar, Group, Button, Stack, Text,
  ActionIcon, SimpleGrid, Paper, FileButton, Divider, Tooltip,
} from "@mantine/core";
import { IconX, IconPlus, IconUpload, IconCheck } from "@tabler/icons-react";
import LocationPicker from "../components/LocationPicker";
import RichTextarea from "./RichTextarea";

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

// A company can have at most this many gallery photos.
// The server has the same number (MAX_COMPANY_IMAGES in uploadMiddleware.ts); keep them equal.
const MAX_COMPANY_IMAGES = 20;

// Stored paths look like "/uploads/companies/15/logo/logo.jpg", so the server
// address has to be added before the browser can load them.
function fullUrl(p?: string): string {
  if (!p) return "";
  return p.startsWith("http") || p.startsWith("blob:") ? p : `${API_HOST}${p}`;
}

// Adds ?t=<time> so the browser loads the new file even when the file name
// (logo.jpg) did not change.
function withCacheBuster(p?: string): string | undefined {
  if (!p) return p;
  return `${p.split("?")[0]}?t=${Date.now()}`;
}

// Picks the language for Google's address suggestion from the pin position.
// Rough bounding box around Japan; everything else gets English. This is a
// shortcut for a two-country project. If more countries are added later,
// replace it with a real country field.
function langForPin(latitude: number, longitude: number): "ja" | "en" {
  const inJapan = latitude >= 24 && latitude <= 46 && longitude >= 122 && longitude <= 154;
  return inJapan ? "ja" : "en";
}

export default function CompanyEditModal({ opened, onClose, company, onSaved }: Props) {
  const [name, setName] = useState(company.name);
  const [phone, setPhone] = useState(company.companyPhone || "");
  const [description, setDescription] = useState(company.description || "");
  // Changes every time the modal opens, so the editor starts again from the saved description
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

  // Counts suggestion requests so a slow, older response can't overwrite the
  // result of a newer map click.
  const suggestionRequestId = useRef(0);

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

  // The typed address and the map pin are independent: typing never touches
  // the coordinates, and clicking the map never touches the typed text.
  // For saved rows (id > 0) this only changes local state; the edit is sent
  // to the server when "Save Changes" is pressed (see handleSave).
  function updateLocationText(index: number, value: string) {
    setLocations((prev) =>
      prev.map((loc, i) => (i === index ? { ...loc, displayAddress: value } : loc))
    );
  }

  // `address` on a draft row holds Google's suggestion text. It is shown under
  // the Map pin box, copied into displayAddress only when the user presses
  // "Use this address", and never sent to the server on save.
  function updateLocationFromMap(index: number, latitude: number, longitude: number) {
    setLocations((prev) =>
      prev.map((loc, i) =>
        i === index ? { ...loc, latitude, longitude, address: undefined } : loc
      )
    );
    fetchAddressSuggestion(index, latitude, longitude);
  }

  // Optional enrichment: any failure just means no suggestion is shown.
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
      if (requestId !== suggestionRequestId.current) return; // a newer click took over

      const text = typeof result.displayName === "string" ? result.displayName : "";
      if (!text) return;

      // Apply only if the row still has the pin we asked about.
      setLocations((prev) =>
        prev.map((loc, i) =>
          i === index && loc.latitude === latitude && loc.longitude === longitude
            ? { ...loc, address: text }
            : loc
        )
      );
    } catch {
      // Suggestion is optional; ignore network errors.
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

  // Unsaved draft rows (id === 0, never hit the server) just get dropped locally.
  // Rows already persisted (id > 0) go through the delete endpoint.
  // Errors from the server (e.g. 409 "last remaining location") surface in the
  // deleteError modal instead of a browser alert().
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
        // Show the server's own message (for example the 20 photo limit)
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

  // Persists one new (id === 0) location. Only the typed address is required;
  // the map pin is optional.
  // Returns the saved row on success, or null on failure/no-op — callers that
  // need to chain a Save Changes call right after this one should use the
  // returned row rather than reading `locations` state, since setLocations()
  // here won't be reflected in that variable until the next render.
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
      return saved;
    } catch {
      alert("Something went wrong saving that location.");
      return null;
    } finally {
      setSavingLocationIndex(null);
    }
  }

  // Sends edited display addresses of already-saved locations to the server.
  // "Edited" means the text differs from the version in the `company` prop
  // (what the server gave us when the modal opened). Returns the full list
  // with the server's updated rows swapped in, or null if anything failed.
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

  // Entry point for the "Save Changes" button. If there's an unsaved draft
  // location sitting in the form, we stop and ask the admin what to do with
  // it via a modal (instead of silently discarding it, or blocking with a
  // browser confirm()). Otherwise we just save immediately.
  function handleSaveClick() {
    const draftIndex = locations.findIndex((loc) => loc.id === 0 && loc.displayAddress.trim());
    if (draftIndex !== -1) {
      setUnsavedDraftWarning({ index: draftIndex, address: locations[draftIndex].displayAddress });
      return;
    }
    handleSave();
  }

  // Saves edited addresses of persisted locations, then name / phone / description / logo.
  // New locations still save immediately via the Save Location button, and
  // deletes happen immediately too.
  // Only ever sends persisted locations (id !== 0) up to the parent, so a
  // draft that was never saved can't leak into onSaved and "look" saved
  // until refresh reveals it never actually was.
  //
  // overrideLocations lets a caller that just awaited handleSaveLocation()
  // pass the freshly-saved array directly, instead of reading `locations`
  // state — which, being a stale closure at that point, would still show
  // the just-saved row as id === 0 and wrongly filter it out.
  async function handleSave(overrideLocations?: LocationRow[]) {
    setSaving(true);
    try {
      // Location edits first: if one fails we stop here and keep the modal
      // open, so the admin's typed changes aren't lost.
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

      // Load the company again from the server, exactly like a page refresh does,
      // so the logo shown right after saving is the one that is really stored.
      let fresh = updated;
      try {
        const freshRes = await fetch(`http://localhost:5000/api/companies/${company.id}`);
        if (freshRes.ok) fresh = await freshRes.json();
      } catch {
        // fall back to the reply of the save request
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

  // "Discard & Continue" from the unsaved-draft modal: drop the draft row
  // locally, then proceed with the normal Save Changes flow. We build the
  // filtered array here and pass it in, because `locations` state won't
  // reflect the removal yet inside this same call.
  async function discardDraftAndSave() {
    if (!unsavedDraftWarning) return;
    const remaining = locations.filter((_, i) => i !== unsavedDraftWarning.index);
    setLocations(remaining);
    setUnsavedDraftWarning(null);
    await handleSave(remaining);
  }

  // "Save Location & Continue" from the unsaved-draft modal: persist the
  // draft first (reusing the same logic as the per-row Save Location
  // button), then proceed with Save Changes — passing the merged array
  // straight in, since `locations` state won't reflect the save yet.
  async function saveDraftThenSaveChanges() {
    if (!unsavedDraftWarning) return;
    const index = unsavedDraftWarning.index;
    setUnsavedDraftWarning(null);
    const saved = await handleSaveLocation(index);
    if (!saved) return; // save failed — alert already shown, don't proceed
    const mergedLocations = locations.map((loc, i) => (i === index ? saved : loc));
    await handleSave(mergedLocations);
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Edit Company Profile" size="lg" centered  styles={{
    content: {
      overflow: "hidden",
    },
    body: {
      overflowY: "auto",
      maxHeight: "calc(100vh - 150px)",
    },
  }}>
      <Stack gap="md">
        <Group>
          <Avatar src={logoPreview || undefined} radius="md" size={64} />
          <FileButton onChange={handleLogoChange} accept="image/png,image/jpeg">
            {(props) => <Button variant="default" {...props}>Change Logo</Button>}
          </FileButton>
        </Group>

        <TextInput label="Company Name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <TextInput label="Company Phone Number" value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />

        <RichTextarea
          key={editorKey}
          label="Company Description"
          minRows={4}
          placeholder="Tell job seekers about your company..."
          value={description}
          onChange={setDescription}
        />

        <Divider label="Locations" labelPosition="left" />
        {locations.map((loc, i) => {
          const isNew = loc.id === 0;
          const hasPin = Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0;
          const isOnlyLocation = locations.length <= 1;
          const showSuggestion =
            isNew && hasPin && !!loc.address && loc.address !== loc.displayAddress;
          return (
            <Stack key={loc.id || `draft-${i}`} gap="xs">
              <Group justify="space-between">
                <Text size="sm" fw={600}>
                  {loc.title || `Branch ${i + 1}`}{" "}
                  {isNew && <Text component="span" size="xs" c="dimmed">(unsaved)</Text>}
                </Text>
                <Tooltip label="A company must have at least one location" disabled={!isOnlyLocation}>
                  <ActionIcon
                    color="red"
                    variant="subtle"
                    onClick={() => removeLocation(i)}
                    title="Remove location"
                    loading={deletingLocationId === loc.id}
                    disabled={isOnlyLocation}
                  >
                    <IconX size={18} />
                  </ActionIcon>
                </Tooltip>
              </Group>

              <TextInput
                label="Display address"
                description="This is what job seekers will see. Include building, floor, and room details."
                placeholder="e.g. Building 6, Floor 2, Room 101, Myay Nu Condo, Yangon, Myanmar"
                value={loc.displayAddress}
                onChange={(e) => updateLocationText(i, e.currentTarget.value)}
              />

              {isNew && (
                <>
                  <Text size="sm" fw={500}>Pin the location (optional)</Text>
                  <LocationPicker
                    latitude={Number(loc.latitude) || 16.8409}
                    longitude={Number(loc.longitude) || 96.1735}
                    onLocationChange={(latitude, longitude) => {
                      updateLocationFromMap(i, latitude, longitude);
                    }}
                  />
                </>
              )}

              <TextInput
                label="Map pin"
                placeholder="No pin yet, click the map"
                value={hasPin ? `${Number(loc.latitude).toFixed(6)}, ${Number(loc.longitude).toFixed(6)}` : ""}
                disabled
              />

              {isNew && hasPin && suggestingIndex === i && (
                <Text size="xs" c="dimmed">Looking up address…</Text>
              )}

              {showSuggestion && suggestingIndex !== i && (
                <Group gap="xs" wrap="nowrap" align="flex-start">
                  <Text size="xs" c="dimmed" style={{ flex: 1 }}>
                    Google's suggestion: {loc.address}
                  </Text>
                  <Button
                    size="compact-xs"
                    variant="light"
                    onClick={() => updateLocationText(i, loc.address || "")}
                  >
                    Use this address
                  </Button>
                </Group>
              )}

              {isNew && (
                <Group justify="flex-end">
                  <Button
                    size="compact-sm"
                    variant="light"
                    color="green"
                    leftSection={<IconCheck size={14} />}
                    loading={savingLocationIndex === i}
                    onClick={() => handleSaveLocation(i)}
                  >
                    Save Location
                  </Button>
                </Group>
              )}
            </Stack>
          );
        })}
        <Button
          type="button"
          variant="subtle"
          leftSection={<IconPlus size={16} />}
          onClick={addLocation}
        >
          Add Location
        </Button>

        <Divider label={`Company Images (${images.length}/${MAX_COMPANY_IMAGES})`} labelPosition="left" />
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          {images.map((img) => (
            <Paper key={img} withBorder radius="md" style={{ position: "relative", aspectRatio: "1/1", overflow: "hidden" }}>
              <img src={`http://localhost:5000${img}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <ActionIcon
                size="sm"
                variant="filled"
                color="dark"
                style={{ position: "absolute", top: 4, right: 4 }}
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
                  }}
                >
                  <IconUpload size={24} />
                  <Text size="10px">Add Photos</Text>
                </Paper>
              )}
            </FileButton>
          )}
        </SimpleGrid>

        <Group justify="flex-end" mt="md">
          <Button className="btn-modal-cancel" radius="md" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="btn-modal-confirm" radius="md" onClick={handleSaveClick} loading={saving}>Save Changes</Button>
        </Group>
      </Stack>

      <Modal
        opened={!!deleteError}
        onClose={() => setDeleteError(null)}
        title="Can't delete"
        centered
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {deleteError}
          </Text>
          <Button className="btn-modal-confirm" radius="md" fullWidth onClick={() => setDeleteError(null)}>
            Got it
          </Button>
        </Stack>
      </Modal>

      <Modal
        opened={!!unsavedDraftWarning}
        onClose={() => setUnsavedDraftWarning(null)}
        title="Unsaved location"
        centered
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            "{unsavedDraftWarning?.address}" hasn't been saved yet. If you continue without saving it, it will be discarded.
          </Text>
          <Group justify="flex-end" gap="xs">
            <Button className="btn-modal-cancel" radius="md" onClick={() => setUnsavedDraftWarning(null)}>Cancel</Button>
            <Button variant="light" color="red" radius="md" onClick={discardDraftAndSave}>Discard & Continue</Button>
            <Button className="btn-modal-confirm" radius="md" onClick={saveDraftThenSaveChanges}>Save Location & Continue</Button>
          </Group>
        </Stack>
      </Modal>
    </Modal>
  );
}