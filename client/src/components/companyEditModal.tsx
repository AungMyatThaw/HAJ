import { useState, useEffect } from "react";
import {
  Modal, TextInput, Avatar, Group, Button, Stack, Text,
  ActionIcon, SimpleGrid, Paper, FileButton, Divider,
} from "@mantine/core";
import { IconX, IconPlus, IconUpload, IconCheck } from "@tabler/icons-react";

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
  images: string[];
  locations: LocationRow[];
}

interface Props {
  opened: boolean;
  onClose: () => void;
  company: CompanyDetail;
  onSaved: (updated: CompanyDetail) => void;
}

export default function CompanyEditModal({ opened, onClose, company, onSaved }: Props) {
  const [name, setName] = useState(company.name);
  const [phone, setPhone] = useState(company.companyPhone || "");
  const [logoPreview, setLogoPreview] = useState(company.logo || "");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [locations, setLocations] = useState<LocationRow[]>(company.locations || []);
  const [images, setImages] = useState<string[]>(company.images || []);
  const [saving, setSaving] = useState(false);
  const [resolvingIndex, setResolvingIndex] = useState<number | null>(null);
  const [savingLocationIndex, setSavingLocationIndex] = useState<number | null>(null);
  const [deletingLocationId, setDeletingLocationId] = useState<number | null>(null);

  useEffect(() => {
    if (opened && company) {
      setName(company.name || "");
      setPhone(company.companyPhone || "");
      setLogoPreview(company.logo || "");
      setLogoFile(null);
      setLocations(Array.isArray(company.locations) ? company.locations : []);
      setImages(Array.isArray(company.images) ? company.images : []);
    }
  }, [opened, company]);

  // Editing the typed address invalidates any prior geocode result — the admin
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
        alert("Failed to delete location.");
        return;
      }
      setLocations((prev) => prev.filter((_, i) => i !== index));
    } catch {
      alert("Something went wrong deleting that location.");
    } finally {
      setDeletingLocationId(null);
    }
  }

  async function handleImageUpload(file: File | null) {
    if (!file) return;
    const formData = new FormData();
    formData.append("images", file);
    try {
      const res = await fetch(`http://localhost:5000/api/companies/${company.id}/images`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        alert("Failed to upload image.");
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
        alert("Failed to delete image.");
        return;
      }
      const updatedCompany = await res.json();
      setImages(updatedCompany.images ?? []);
    } catch {
      alert("Something went wrong deleting that image.");
    }
  }

  function handleLogoChange(file: File | null) {
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  // Resolves the admin's typed text against the geocoder. Purely additive —
  // never writes back into displayAddress, only into address/lat/lng/etc.
  async function geocodeOne(loc: LocationRow): Promise<{ location: LocationRow; error?: string }> {
    if (!loc.displayAddress.trim()) return { location: loc };

    try {
      const res = await fetch(`http://localhost:5000/api/geocode?address=${encodeURIComponent(loc.displayAddress)}`);
      if (!res.ok) {
        const { error } = await res.json();
        return { location: loc, error: error || "Could not resolve this location." };
      }
      const result = await res.json();
      return {
        location: {
          ...loc,
          address: result.displayName,
          latitude: result.latitude,
          longitude: result.longitude,
          postalCodes: result.postalCode,
          country: result.country,
        },
      };
    } catch {
      return { location: loc, error: "Something went wrong looking up this location." };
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
      if (res.error) {
        alert(res.error);
      }
    } finally {
      setResolvingIndex(null);
    }
  }

  // Persists one new (id === 0) location. Only the typed address is required —
  // geocoding is optional enrichment, not a gate on saving.
  async function handleSaveLocation(index: number) {
    const loc = locations[index];
    if (!loc || loc.id !== 0) return;
    if (!loc.displayAddress.trim()) {
      alert("Enter an address before saving this location.");
      return;
    }

    setSavingLocationIndex(index);
    try {
      const res = await fetch(`http://localhost:5000/api/companies/${company.id}/locations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: loc.title || "",
          displayAddress: loc.displayAddress,
          address: loc.address,
          postalCodes: loc.postalCodes,
          country: loc.country,
          latitude: loc.latitude || undefined,
          longitude: loc.longitude || undefined,
        }),
      });

      if (!res.ok) {
        alert("Failed to save location.");
        return;
      }

      const saved: LocationRow = await res.json();
      setLocations((prev) => prev.map((item, i) => (i === index ? saved : item)));
    } catch {
      alert("Something went wrong saving that location.");
    } finally {
      setSavingLocationIndex(null);
    }
  }

  // Name / phone / logo only now — locations save and delete immediately, above.
  async function handleSave() {
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("companyPhone", phone);
      if (logoFile) {
        formData.append("companyLogo", logoFile);
      }

      const res = await fetch(`http://localhost:5000/api/companies/${company.id}`, {
        method: "PUT",
        body: formData,
      });

      if (!res.ok) {
        alert("Failed to save company profile.");
        return;
      }

      const updated = await res.json();
      onSaved({ ...updated, locations, images });
      onClose();
    } catch {
      alert("Something went wrong saving the company profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Edit Company Profile" size="lg" centered>
      <Stack gap="md">
        <Group>
          <Avatar src={logoPreview || undefined} radius="md" size={64} />
          <FileButton onChange={handleLogoChange} accept="image/png,image/jpeg">
            {(props) => <Button variant="default" {...props}>Change Logo</Button>}
          </FileButton>
        </Group>

        <TextInput label="Company Name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <TextInput label="Company Phone Number" value={phone} onChange={(e) => setPhone(e.currentTarget.value)} />

        <Divider label="Locations" labelPosition="left" />
        {locations.map((loc, i) => {
          const isNew = loc.id === 0;
          const isResolved = Boolean(loc.address) && Number(loc.latitude) !== 0 && Number(loc.longitude) !== 0;
          return (
            <Stack key={loc.id || `draft-${i}`} gap={4}>
              <Text size="sm" fw={600}>
                {loc.title || `Branch ${i + 1}`} {isNew && <Text component="span" size="xs" c="dimmed">(unsaved)</Text>}
              </Text>

              <Group align="flex-end" wrap="wrap">
                <TextInput
                  label="Address"
                  placeholder="e.g. 123 Bogyoke Aung San Road, Yangon, Myanmar"
                  style={{ flex: 1, minWidth: 220 }}
                  value={loc.displayAddress}
                  disabled={!isNew}
                  onChange={(e) => updateLocationText(i, e.currentTarget.value)}
                />
                <ActionIcon
                  color="red"
                  variant="subtle"
                  onClick={() => removeLocation(i)}
                  title="Remove location"
                  loading={deletingLocationId === loc.id}
                >
                  <IconX size={18} />
                </ActionIcon>
              </Group>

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

              <Group gap="md" align="center">
                {isNew && loc.displayAddress.trim() && !isResolved && (
                  <Button
                    size="compact-xs"
                    variant="subtle"
                    color="blue"
                    loading={resolvingIndex === i}
                    onClick={() => handleResolveAddress(i)}
                  >
                    Check Coordinates (optional)
                  </Button>
                )}
                {isNew && (
                  <Button
                    size="compact-xs"
                    variant="light"
                    color="green"
                    leftSection={<IconCheck size={14} />}
                    loading={savingLocationIndex === i}
                    disabled={!loc.displayAddress.trim()}
                    onClick={() => handleSaveLocation(i)}
                  >
                    Save Location
                  </Button>
                )}
              </Group>
            </Stack>
          );
        })}
        <Button variant="subtle" leftSection={<IconPlus size={16} />} onClick={addLocation}>
          Add Location
        </Button>

        <Divider label="Company Images" labelPosition="left" />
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
        </SimpleGrid>

        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} loading={saving}>Save Changes</Button>
        </Group>
      </Stack>
    </Modal>
  );
}