import { useEffect, useState } from "react";
import {
  Card,
  Text,
  Title,
  Loader,
  Stack,
  Divider,
  Grid,
  Paper,
  Group,
  Button,
  Avatar,
  AppShell,
  Container,
  Box,
  TextInput,
  Textarea,
  NumberInput,
  ActionIcon,
  SimpleGrid,
} from "@mantine/core";
import { useParams, useNavigate } from "react-router-dom";
import { IconTrash, IconPlus } from "@tabler/icons-react";
import type { JobDetail, JobPropertyRow } from "../types/job";
import { FileInput  } from "@mantine/core";
import { IconPhoto } from "@tabler/icons-react"
import { Modal } from "@mantine/core";

function AdminJobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [galleryOpen, setGalleryOpen ] = useState(false);

  useEffect(() => {
    if (!id) return;

    fetch(`http://localhost:5000/api/jobs/${id}`)
      .then((res) => res.json())
      .then((data: JobDetail) => {
        setJob(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  const updateField = <K extends keyof JobDetail>(
    field: K,
    value: JobDetail[K]
  ) => {
    setJob((prev) => (prev ? { ...prev, [field]: value } : prev));
  };

  const updateProperty = (
    index: number,
    field: keyof JobPropertyRow,
    value: string
  ) => {
    setJob((prev) => {
      if (!prev) return prev;
      const properties = [...prev.properties];
      properties[index] = { ...properties[index], [field]: value };
      return { ...prev, properties };
    });
  };

  const addProperty = () => {
    setJob((prev) => {
      if (!prev) return prev;
      const newProp: JobPropertyRow = {
        id: -Date.now(), // temp negative id, backend should assign real one
        jobPostId: prev.id,
        jobPropertyKey: "",
        body: "",
      };
      return { ...prev, properties: [...prev.properties, newProp] };
    });
  };

  const removeProperty = (index: number) => {
    setJob((prev) => {
      if (!prev) return prev;
      const properties = prev.properties.filter((_, i) => i !== index);
      return { ...prev, properties };
    });
  };

  const [uploadingImages, setUploadingImages] = useState(false);

  const handleImageUpload = async (files: File[]) => {
    if (!files.length || !id) return;
    setUploadingImages(true);
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("images", file));

      const res = await fetch(`http://localhost:5000/api/jobs/${id}`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Upload failed");
      const updated: JobDetail = await res.json();
      setJob(updated);
    } catch (err) {
      console.log(err);
    } finally {
      setUploadingImages(false);
    }
  };

  const handleImageDelete = async (imagePath: string) => {
    if (!id) return;
    try {
      const res = await fetch(`http://localhost:5000/api/jobs/${id}/images`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imagePath }),
      });
      if (!res.ok) throw new Error("Delete failed");
      const updated: JobDetail = await res.json();
      setJob(updated);
    } catch (err) {
      console.log(err);
    }
  };

  const handleSave = async () => {
    if (!job || !id) return;
    setSaving(true);
    try {
      const res = await fetch(`http://localhost:5000/api/jobs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(job),
      });
      if (!res.ok) throw new Error("Save failed");
      navigate("/admin/jobs", { state: { highlightId: job.id }});
    } catch (err) {
      console.log(err);
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <Container size="lg" py={100}>
        <Loader size="xl" />
      </Container>
    );

  if (!job)
    return (
      <Container size="lg" py={100}>
        <Text size="xl" fw={700}>
          Job not found
        </Text>
        <Button mt="md" color="green" onClick={() => navigate("/admin/jobs")}>
          Back to Admin Jobs
        </Button>
      </Container>
    );

  return (
    <AppShell header={{ height: 70 }} padding="md">
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Text fw={800} size="xl">
              Edit Job
            </Text>
            <Group>
              <Button variant="subtle" onClick={() => navigate("/admin/jobs")}>
                Cancel
              </Button>
              <Button color="green" loading={saving} onClick={handleSave}>
                Save Changes
              </Button>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          {/* Header Card */}
          <Paper shadow="sm" radius="md" withBorder p="lg">
            <Stack gap="md">
              <TextInput
                label="Job Title"
                value={job.title}
                onChange={(e) => updateField("title", e.currentTarget.value)}
              />
              <TextInput
                label="Company"
                value={job.company ?? ""}
                onChange={(e) => updateField("company", e.currentTarget.value)}
              />
              <TextInput
                label="Location"
                value={job.location ?? ""}
                onChange={(e) => updateField("location", e.currentTarget.value)}
              />
              <TextInput
                label="Employment Type"
                value={job.type ?? ""}
                onChange={(e) => updateField("type", e.currentTarget.value)}
              />

              <Group grow>
                <NumberInput
                  label="Salary Min"
                  value={job.salaryMin ?? undefined}
                  onChange={(val) =>
                    updateField("salaryMin", typeof val === "number" ? val : null)
                  }
                />
                <NumberInput
                  label="Salary Max"
                  value={job.salaryMax ?? undefined}
                  onChange={(val) =>
                    updateField("salaryMax", typeof val === "number" ? val : null)
                  }
                />
                <TextInput
                  label="Salary Type"
                  value={job.salaryType ?? ""}
                  onChange={(e) =>
                    updateField("salaryType", e.currentTarget.value)
                  }
                />
              </Group>

              <Textarea
                label="Description"
                autosize
                minRows={3}
                value={job.description ?? ""}
                onChange={(e) =>
                  updateField("description", e.currentTarget.value)
                }
              />
                            <Stack gap="xs">
                <Text size="sm" fw={500}>Job Images</Text>
                {job.images.length > 0 && (
                  <Group gap="sm" wrap="wrap">
                    {job.images.map((imgPath) => (
                      <div key={imgPath} style={{ position: "relative" }}>
                        <img
                          src={`http://localhost:5000${imgPath}`}
                          alt="job"
                          style={{
                            width: 100,
                            height: 100,
                            objectFit: "cover",
                            borderRadius: 8,
                            border: "1px solid #dee2e6",
                          }}
                        />
                        <ActionIcon
                          size="xs"
                          color="red"
                          variant="filled"
                          radius="xl"
                          style={{ position: "absolute", top: -6, right: -6 }}
                          onClick={() => handleImageDelete(imgPath)}
                        >
                          <IconTrash size={12} />
                        </ActionIcon>
                      </div>
                    ))}
                  </Group>
                )}
                <FileInput
                  placeholder="Add more photos"
                  leftSection={<IconPhoto size={16} />}
                  multiple
                  accept="image/*"
                  disabled={uploadingImages || job.images.length >= 6}
                  onChange={(files: File[]) => handleImageUpload(files ?? [])}
                />
              </Stack>
            </Stack>
            
          </Paper>

          {job.images && job.images.length > 0 && (
            <Paper shadow="sm" radius="md" withBorder p="md" mt="xl">
              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                <Box
                  style={{
                    gridRow: "span 2",
                    cursor: "pointer",
                    borderRadius: 8,
                    overflow: "hidden",
                    height: 300,
                  }}
                  onClick={() => setGalleryOpen(true)}
                >
                  <img
                    src={`http://localhost:5000${job.images[0]}`}
                    alt="Main"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </Box>

                {job.images.slice(1, 5).map((img, index) => (
                  <Box
                    key={img}
                    style={{
                      position: "relative",
                      cursor: "pointer",
                      borderRadius: 8,
                      overflow: "hidden",
                      height: 145,
                    }}
                    onClick={() => setGalleryOpen(true)}
                  >
                    <img
                      src={`http://localhost:5000${img}`}
                      alt={`Photo ${index + 2}`}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    {index === 3 && job.images.length > 5 && (
                      <Box
                        style={{
                          position: "absolute",
                          inset: 0,
                          backgroundColor: "rgba(0,0,0,0.55)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "white",
                          fontWeight: 700,
                          fontSize: 18,
                        }}
                      >
                        +{job.images.length - 5} more
                      </Box>
                    )}
                  </Box>
                ))}
              </SimpleGrid>
            </Paper>
          )}

          <Modal
            opened={galleryOpen}
            onClose={() => setGalleryOpen(false)}
            title="All Photos"
            size="xl"
          >
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              {job.images?.map((img) => (
                <img
                  key={img}
                  src={`http://localhost:5000${img}`}
                  alt="Job"
                  style={{ width: "100%", borderRadius: 8, objectFit: "cover" }}
                />
              ))}
            </SimpleGrid>
          </Modal>
          

          <Grid mt="xl">
            {/* Job Properties */}
            <Grid.Col span={{ base: 12, md: 8 }}>
              <Paper p="xl" radius="md" withBorder bg="white">
                <Group justify="space-between" mb="md">
                  <Title order={3}>Job Details Sections</Title>
                  <Button
                    size="xs"
                    variant="light"
                    leftSection={<IconPlus size={14} />}
                    onClick={addProperty}
                  >
                    Add Section
                  </Button>
                </Group>

                <Stack gap="md">
                  {job.properties.map((prop, index) => (
                    <Card key={prop.id} shadow="xs" padding="md" radius="md" withBorder>
                      <Group justify="space-between" align="flex-start" mb="xs">
                        <TextInput
                          placeholder="Section title (e.g. Requirements)"
                          value={prop.jobPropertyKey}
                          onChange={(e) =>
                            updateProperty(
                              index,
                              "jobPropertyKey",
                              e.currentTarget.value
                            )
                          }
                          flex={1}
                          mr="sm"
                        />
                        <ActionIcon
                          color="red"
                          variant="subtle"
                          onClick={() => removeProperty(index)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>
                      <Textarea
                        placeholder="Content"
                        autosize
                        minRows={2}
                        value={prop.body}
                        onChange={(e) =>
                          updateProperty(index, "body", e.currentTarget.value)
                        }
                      />
                    </Card>
                  ))}
                  {job.properties.length === 0 && (
                    <Text size="sm" c="dimmed">
                     No sections yet. Click "Add Section" to create one.
                    </Text>
                  )}
                </Stack>
              </Paper>
            </Grid.Col>

            {/* Company Sidebar */}
            <Grid.Col span={{ base: 12, md: 4 }}>
              <Card shadow="sm" radius="md" withBorder bg="white">
                <Title order={3}>Company Info</Title>
                <Divider my="md" />

                <Group gap="sm" mb="md">
                  <Avatar src={job.logo ?? undefined} radius="md" size="lg" color="blue">
                    {(job.company ?? "??").slice(0, 2).toUpperCase()}
                  </Avatar>
                </Group>

                <Stack gap="sm">
                  <TextInput
                    label="Logo URL"
                    value={job.logo ?? ""}
                    onChange={(e) => updateField("logo", e.currentTarget.value)}
                  />
                  <TextInput
                    label="Company Phone"
                    value={job.companyPhone ?? ""}
                    onChange={(e) =>
                      updateField("companyPhone", e.currentTarget.value)
                    }
                  />
                </Stack>

                <Text size="sm" c="dimmed" mt="md">
                  Posted on{" "}
                  {job.createdAt
                    ? new Date(job.createdAt).toLocaleDateString()
                    : "N/A"}
                </Text>
              </Card>
            </Grid.Col>
          </Grid>
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}

export default AdminJobDetails;