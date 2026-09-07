import { useState } from "react";
import {
  Modal, TextInput, Avatar, Group, Button, Stack, Text,
  ActionIcon, SimpleGrid, Paper, FileButton, Divider,
} from "@mantine/core";
import { IconX, IconPlus, IconUpload } from "@tabler/icons-react";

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

// UI-only extension — resolvedDisplayName never gets sent to the backend,
// it's just feedback shown after a successful geocode lookup.
type EditableLocationRow = LocationRow & { resolvedDisplayName?: string };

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
  const [locations, setLocations] = useState<EditableLocationRow[]>(company.locations);
  const [images, setImages] = useState<string[]>(company.images);

  function updateLocation(index: number, field: keyof EditableLocationRow, value: string) {
    setLocations((prev) =>
      prev.map((loc, i) =>
        i === index
          ? {
              ...loc,
              [field]: value,
              // editing the address invalidates any previously found coordinates
              ...(field === "address" ? { latitude: 0, longitude: 0, resolvedDisplayName: undefined } : {}),
            }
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

  async function findLocation(index: number) {
    const address = locations[index].address;
    if (!address.trim()) return;

    try {
      const res = await fetch(`http://localhost:5000/api/geocode?address=${encodeURIComponent(address)}`);
      if (!res.ok) {
        const { error } = await res.json();
        alert(error || "Location not found.");
        return;
      }
      const result = await res.json();
      setLocations((prev) =>
        prev.map((loc, i) =>
          i === index
            ? {
                ...loc,
                latitude: result.latitude,
                longitude: result.longitude,
                postalCodes: result.postalCode,
                country: result.country,
                resolvedDisplayName: result.displayName,
              }
            : loc
        )
      );
    } catch {
      alert("Something went wrong looking up that address.");
    }
  }

  function removeImage(img: string) {
    setImages((prev) => prev.filter((i) => i !== img));
    // TODO: call DELETE /api/companies/:id/images once wired to backend
  }

  function handleLogoChange(file: File | null) {
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  function handleSave() {
    // TODO: replace with a real PUT /api/companies/:id call once that
    // endpoint exists (name/phone/logo/locations), plus the already-built
    // image endpoints for anything added via the upload tile below.
    console.log({ name, phone, logoFile, locations, images });
    onSaved({ ...company, name, companyPhone: phone, logo: logoPreview, locations, images });
    onClose();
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
            <Group align="flex-end" wrap="wrap">
              <TextInput
                label="Location Name"
                value={loc.title}
                onChange={(e) => updateLocation(i, "title", e.currentTarget.value)}
              />
              <TextInput
                label="Address"
                style={{ flex: 1, minWidth: 220 }}
                value={loc.address}
                onChange={(e) => updateLocation(i, "address", e.currentTarget.value)}
              />
              <Button variant="default" onClick={() => findLocation(i)}>
                Find
              </Button>
              <ActionIcon color="red" variant="subtle" onClick={() => removeLocation(i)}>
                <IconX size={18} />
              </ActionIcon>
            </Group>
            {loc.latitude !== 0 && (
              <Text size="xs" c="dimmed">
                Found: {loc.resolvedDisplayName ?? `${loc.latitude}, ${loc.longitude}`}
              </Text>
            )}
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
          <Paper
            withBorder
            radius="md"
            style={{
              aspectRatio: "1/1", display: "flex", alignItems: "center",
              justifyContent: "center", cursor: "pointer",
            }}
          >
            <IconUpload size={24} />
          </Paper>
        </SimpleGrid>

        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave}>Save Changes</Button>
        </Group>
      </Stack>
    </Modal>
  );
}