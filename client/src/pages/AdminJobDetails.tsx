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
  Alert,
} from "@mantine/core";
import { useParams, useNavigate } from "react-router-dom";
import { IconTrash, IconPlus, IconAlertCircle, IconArrowLeft } from "@tabler/icons-react";
import type { JobDetail, JobPropertyRow } from "../types/job";

function AdminJobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    fetch(`http://localhost:5000/api/jobs/${id}?admin=true`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load job details");
        return res.json();
      })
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

  const handleSave = async () => {
    if (!job || !id) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`http://localhost:5000/api/jobs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(job),
      });
      if (!res.ok) throw new Error("Save failed. Please check your data and try again.");
      navigate("/dashboard");
    } catch (err: any) {
      console.error(err);
      setSaveError(err.message || "Failed to save job changes.");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <Container size="lg" py={100} style={{ textAlign: "center" }}>
        <Loader size="xl" color="green" />
      </Container>
    );

  if (!job)
    return (
      <Container size="lg" py={100}>
        <Stack align="center" gap="md">
          <Text size="xl" fw={700}>
            Job not found
          </Text>
          <Button color="green" leftSection={<IconArrowLeft size={16} />} onClick={() => navigate("/dashboard")}>
            Back to Dashboard
          </Button>
        </Stack>
      </Container>
    );

  return (
    <AppShell header={{ height: 70 }} padding="md">
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Group gap="sm">
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() => navigate("/dashboard")}
                title="Back to Dashboard"
              >
                <IconArrowLeft size={20} />
              </ActionIcon>
              <Text fw={800} size="xl">
                Edit Job #{job.id}
              </Text>
            </Group>
            <Group>
              <Button variant="default" onClick={() => navigate("/dashboard")}>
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
          {saveError && (
            <Alert icon={<IconAlertCircle size={16} />} color="red" radius="md" mb="lg">
              {saveError}
            </Alert>
          )}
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
            </Stack>
          </Paper>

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
                  <Avatar
                    src={
                      job.logo
                        ? job.logo.startsWith("http")
                          ? job.logo
                          : `http://localhost:5000${job.logo}`
                        : undefined
                    }
                    radius="md"
                    size="lg"
                    color="blue"
                  >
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