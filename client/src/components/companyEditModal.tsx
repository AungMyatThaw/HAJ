import { useState } from "react";
import {
  Modal, TextInput, Avatar, Group, Button, Stack,
  ActionIcon, SimpleGrid, Paper, FileButton, Divider,
} from "@mantine/core";
import { IconX, IconUpload } from "@tabler/icons-react";

interface CompanyDetail {
  id: number;
  name: string;
  logo: string;
  companyPhone?: string;
  phoneNumber?: string;
  images: string[];
  locations: any[];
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
  const [images, setImages] = useState<string[]>(company.images);
  const [saving, setSaving] = useState(false);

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

  async function handleSave() {
    setSaving(true);
    const formData = new FormData();
    formData.append("name", name);
    formData.append("phoneNumber", phone);
    if (logoFile) {
      formData.append("companyLogo", logoFile);
    }

    try {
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
                  aspectRatio: "1/1", display: "flex", alignItems: "center",
                  justifyContent: "center", cursor: "pointer",
                }}
              >
                <IconUpload size={24} />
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