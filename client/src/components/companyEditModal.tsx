import { useState, useEffect } from "react";
import {
  Modal, TextInput, Avatar, Group, Button, Stack, Text,
  ActionIcon, SimpleGrid, Paper, FileButton, Divider,
} from "@mantine/core";
import { IconX, IconPlus, IconUpload, IconMapPin } from "@tabler/icons-react";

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

interface CompanyDetail {
  id: number;
  name: string;
  logo: string;
  companyPhone?: string;
  phoneNumber?: string;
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
  const [phone, setPhone] = useState(company.companyPhone || company.phoneNumber || "");
  const [logoPreview, setLogoPreview] = useState(company.logo);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [locations, setLocations] = useState<LocationRow[]>(company.locations || []);
  const [images, setImages] = useState<string[]>(company.images || []);
  const [saving, setSaving] = useState(false);
  const [resolvingIndex, setResolvingIndex] = useState<number | null>(null);

  useEffect(() => {
    if (opened && company) {
      setName(company.name || "");
      setPhone(company.companyPhone || company.phoneNumber || "");
      setLogoPreview(company.logo || "");
      setLogoFile(null);
      setLocations(Array.isArray(company.locations) ? company.locations : []);
      setImages(Array.isArray(company.images) ? company.images : []);
    }
  }, [opened, company]);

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
        companyId: company.id,
        title: "",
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
    setLocations((prev) => prev.filter((_, i) => i !== index));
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

  async function geocodeOne(loc: LocationRow): Promise<{ location: LocationRow; error?: string }> {
    if (!loc.address.trim()) return { location: loc };

    try {
      const res = await fetch(`http://localhost:5000/api/geocode?address=${encodeURIComponent(loc.address)}`);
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
        alert(res.error);
      }
    } finally {
      setResolvingIndex(null);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const results = await Promise.all(locations.map(geocodeOne));

      const errors = results.filter((r) => r.error);
      if (errors.length > 0) {
        alert(errors.map((r) => r.error).join("\n"));
        setSaving(false);
        return;
      }

      const resolvedLocations = results.map((r, i) => ({
        ...r.location,
        title: `Branch ${i + 1}`,
      }));

      const formData = new FormData();
      formData.append("name", name);
      formData.append("phoneNumber", phone);
      formData.append("locations", JSON.stringify(resolvedLocations));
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
      onSaved(updated);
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
        {locations.map((loc, i) => (
          <Stack key={i} gap={4}>
            <Text size="sm" fw={600}>Branch {i + 1}</Text>
            <Group align="flex-end" wrap="wrap">
              <TextInput
                label="Address"
                placeholder="e.g. Yangon, or Yangon, Myanmar"
                style={{ flex: 1, minWidth: 220 }}
                value={loc.address}
                onChange={(e) => updateLocationText(i, e.currentTarget.value)}
                onBlur={() => {
                  if (loc.address.trim() && (Number(loc.latitude) === 0 || Number(loc.longitude) === 0)) {
                    handleResolveAddress(i);
                  }
                }}
              />
              <ActionIcon color="red" variant="subtle" onClick={() => removeLocation(i)} title="Remove location">
                <IconX size={18} />
              </ActionIcon>
            </Group>
            <Group gap="md" align="center">
              <Text size="xs" c={Number(loc.latitude) !== 0 ? "teal" : "dimmed"}>
                Latitude: {Number(loc.latitude) !== 0 ? loc.latitude : "Not set"}
              </Text>
              <Text size="xs" c={Number(loc.longitude) !== 0 ? "teal" : "dimmed"}>
                Longitude: {Number(loc.longitude) !== 0 ? loc.longitude : "Not set"}
              </Text>
              {loc.address.trim() && Number(loc.latitude) === 0 && (
                <Button
                  size="compact-xs"
                  variant="subtle"
                  color="blue"
                  loading={resolvingIndex === i}
                  onClick={() => handleResolveAddress(i)}
                >
                  Check Coordinates
                </Button>
              )}
            </Group>
          </Stack>
        ))}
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