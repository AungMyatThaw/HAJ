import { useEffect, useState, useMemo } from "react";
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
  Select
} from "@mantine/core";
import { useParams, useNavigate } from "react-router-dom";
import { IconTrash, IconPlus, IconX, IconChevronLeft, IconChevronRight, IconPhoto, IconPhone } from "@tabler/icons-react";
import type { JobDetail, JobPropertyRow } from "../types/job";
import { useRequireAdmin } from "../utils/adminCheck";
import CompanyImagePicker from "../components/CompanyImagePicker";

interface SkillCategoryWithKeys {
  id: number;
  name: string;
  keys: { id: number; name: string }[];
}

// One skill row inside a category section
interface SkillRow {
  tempId: string;
  skillKeyId: number | null;
  importanceLevel: string;
}

// One category section, containing multiple skill rows
interface CategorySection {
  tempId: string;
  skillCategoryId: number | null;
  skills: SkillRow[];
}

// Errors for the fields this page can edit. Start/end dates and job group are
// not editable here, so they are intentionally not validated on this page.
type EditErrors = Partial<
  Record<
    | "title"
    | "company"
    | "location"
    | "type"
    | "salaryType"
    | "salaryMin"
    | "salaryMax"
    | "description",
    string
  >
>;

function validateJobEdit(job: JobDetail): EditErrors {
  const errors: EditErrors = {};

  if (!(job.title ?? "").trim()) errors.title = "Job title is required.";
  if (!(job.company ?? "").trim()) errors.company = "Company is required.";
  if (!(job.location ?? "").trim()) errors.location = "Location is required.";
  if (!(job.type ?? "").trim()) errors.type = "Employment type is required.";
  if (!job.salaryType) errors.salaryType = "Salary type is required.";

  if (job.salaryType !== "Negotiable") {
    // typeof check handles both null (what this page's inputs set) and undefined
    const hasMin = typeof job.salaryMin === "number";
    const hasMax = typeof job.salaryMax === "number";

    if (!hasMin) errors.salaryMin = "Minimum salary is required.";
    if (!hasMax) errors.salaryMax = "Maximum salary is required.";

    if (hasMin && (job.salaryMin as number) < 0) errors.salaryMin = "Salary can't be negative.";
    if (hasMax && (job.salaryMax as number) < 0) errors.salaryMax = "Salary can't be negative.";

    if (hasMin && hasMax && (job.salaryMin as number) > (job.salaryMax as number)) {
      errors.salaryMax = "Maximum salary must be greater than or equal to minimum.";
    }
  }

  if (!(job.description ?? "").trim()) errors.description = "Description is required.";

  return errors;
}

function AdminJobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const admin = useRequireAdmin();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [errors, setErrors] = useState<EditErrors>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [companyImages, setCompanyImages] = useState<string[]>([]);
  const [companyLocations, setCompanyLocations] = useState<{ title?: string; displayAddress?: string; address?: string }[]>([]);
  const [pickerOpened, setPickerOpened] = useState(false);

  // Grouped skill sections, same shape as AdminJobCreate
  const [sections, setSections] = useState<CategorySection[]>([]);
  const [skillCategories, setSkillCategories] = useState<SkillCategoryWithKeys[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [skillsHydrated, setSkillsHydrated] = useState(false);

  useEffect(() => {
    if (!id) return;

    fetch(`http://localhost:5000/api/jobs/${id}?admin=true`)
      .then((res) => res.json())
      .then((data: JobDetail) => {
        setJob(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!admin?.companyId) return;
    fetch(`http://localhost:5000/api/companies/${admin.companyId}`)
      .then((res) => res.json())
      .then((data: { images?: string[]; locations?: { title?: string; displayAddress?: string; address?: string }[] }) => {
        setCompanyImages(data.images ?? []);
        setCompanyLocations(data.locations ?? []);
      })
      .catch((err) => console.log(err));
  }, [admin]);

  useEffect(() => {
    const targetCompanyId = admin?.companyId;
    if (!targetCompanyId) {
      setLoadingSkills(false);
      return;
    }
    setLoadingSkills(true);
    fetch(`http://localhost:5000/api/skills?companyId=${targetCompanyId}`)
      .then((res) => res.json())
      .then((data: SkillCategoryWithKeys[]) => setSkillCategories(data))
      .catch((err) => console.log(err))
      .finally(() => setLoadingSkills(false));
  }, [admin?.companyId]);

  // Rehydrate the grouped sections editor from job.skillSets once both the job
  // and the skill categories have loaded. Only runs once per page load.
  useEffect(() => {
    if (!job || skillsHydrated || loadingSkills) return;

    const byCategory = new Map<number, SkillRow[]>();
    (job.skillSets ?? []).forEach((ss, i) => {
      const row: SkillRow = {
        tempId: `sk-${ss.skillKeyId}-${i}`,
        skillKeyId: ss.skillKeyId,
        importanceLevel:
          ss.importanceLevel?.toLowerCase() === "preferred" ? "Preferred" : "Required",
      };
      const list = byCategory.get(ss.skillCategoryId) ?? [];
      list.push(row);
      byCategory.set(ss.skillCategoryId, list);
    });

    const hydrated: CategorySection[] = Array.from(byCategory.entries()).map(
      ([skillCategoryId, skills], i) => ({
        tempId: `sec-${skillCategoryId}-${i}`,
        skillCategoryId,
        skills,
      })
    );

    setSections(hydrated);
    setSkillsHydrated(true);
  }, [job, loadingSkills, skillsHydrated]);

  const updateField = <K extends keyof JobDetail>(
    field: K,
    value: JobDetail[K]
  ) => {
    setJob((prev) => (prev ? { ...prev, [field]: value } : prev));

    // Editing a field clears its old error so stale messages don't linger until
    // the next submit. The three salary fields share one range rule, so they
    // clear each other's min/max errors.
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field as keyof EditErrors];
      if (field === "salaryMin" || field === "salaryMax" || field === "salaryType") {
        delete next.salaryMin;
        delete next.salaryMax;
      }
      return next;
    });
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
        id: -Date.now(),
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

  const removeSelectedImage = (imgPath: string) => {
    setJob((prev) =>
      prev ? { ...prev, images: prev.images.filter((img) => img !== imgPath) } : prev
    );
  };

  // --- Grouped skill section helpers (mirrors AdminJobCreate) ---

  const addCategorySection = (skillCategoryId: number) => {
    setSections((prev) => [
      ...prev,
      { tempId: `sec-${Date.now()}`, skillCategoryId, skills: [] },
    ]);
  };

  const removeCategorySection = (sectionTempId: string) => {
    setSections((prev) => prev.filter((s) => s.tempId !== sectionTempId));
  };

  const addSkillRow = (sectionTempId: string) => {
    setSections((prev) =>
      prev.map((s) =>
        s.tempId === sectionTempId
          ? {
              ...s,
              skills: [
                ...s.skills,
                { tempId: `sk-${Date.now()}`, skillKeyId: null, importanceLevel: "Required" },
              ],
            }
          : s
      )
    );
  };

  const updateSkillRow = (sectionTempId: string, skillTempId: string, patch: Partial<SkillRow>) => {
    setSections((prev) =>
      prev.map((s) =>
        s.tempId === sectionTempId
          ? {
              ...s,
              skills: s.skills.map((sk) =>
                sk.tempId === skillTempId ? { ...sk, ...patch } : sk
              ),
            }
          : s
      )
    );
  };

  const removeSkillRow = (sectionTempId: string, skillTempId: string) => {
    setSections((prev) =>
      prev.map((s) =>
        s.tempId === sectionTempId
          ? { ...s, skills: s.skills.filter((sk) => sk.tempId !== skillTempId) }
          : s
      )
    );
  };

  // Categories not yet added as a section, available in the "+ Add Category" dropdown
  const availableCategories = useMemo(() => {
    const usedIds = sections.map((s) => s.skillCategoryId);
    return skillCategories.filter((c) => !usedIds.includes(c.id));
  }, [skillCategories, sections]);

  const handleSave = async () => {
    if (!job || !id) return;

    // Validate on submit. Stop here if anything is wrong; the errors state
    // drives the red messages under each field.
    const validationErrors = validateJobEdit(job);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setSaving(true);
    try {
      // Flatten grouped sections back into individual rows for the API,
      // dropping incomplete rows that still have no skill selected.
      const flattenedSkills = sections.flatMap((section) =>
        section.skills
          .filter((sk) => sk.skillKeyId !== null)
          .map((sk) => ({
            skillCategoryId: section.skillCategoryId,
            skillKeyId: sk.skillKeyId,
            importanceLevel: sk.importanceLevel || "Required",
          }))
      );

      const res = await fetch(`http://localhost:5000/api/jobs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...job, skillSets: flattenedSkills }),
      });
      if (!res.ok) throw new Error("Save failed");
      navigate("/dashboard", { state: { highlightId: job.id } });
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

  const companyName = job.company ?? "Unknown Company";
  console.log("job.location:", JSON.stringify(job.location));
  console.log(
    "branch options:",
    companyLocations.map((loc) => JSON.stringify(loc.displayAddress || loc.address))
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
              <Button variant="subtle" onClick={() => navigate("/dashboard")}>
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
                error={errors.title}
              />
              <TextInput
                label="Company"
                value={job.company ?? ""}
                onChange={(e) => updateField("company", e.currentTarget.value)}
                error={errors.company}
              />
              <Select
                label="Location"
                placeholder="Select a branch location"
                data={companyLocations.map((loc, index) => {
                  const displayAddress = loc.displayAddress || loc.address || "No address specified";
                  return {
                    value: displayAddress,
                    label: `${loc.title || `Branch ${index + 1}`} - ${displayAddress}`,
                  };
                })}
                value={job.location || null}
                onChange={(val) => updateField("location", val ?? "")}
                searchable
                error={errors.location}
              />
              <TextInput
                label="Employment Type"
                value={job.type ?? ""}
                onChange={(e) => updateField("type", e.currentTarget.value)}
                error={errors.type}
              />

              <Group grow align="flex-start">
                <NumberInput
                  label="Salary Min"
                  min={0}
                  value={job.salaryMin ?? ""}
                  onChange={(val) =>
                    updateField("salaryMin", typeof val === "number" ? val : null)
                  }
                  disabled={job.salaryType === "Negotiable"}
                  placeholder={job.salaryType === "Negotiable" ? "Negotiable" : undefined}
                  error={errors.salaryMin}
                />
                <NumberInput
                  label="Salary Max"
                  min={0}
                  value={job.salaryMax ?? ""}
                  onChange={(val) =>
                    updateField("salaryMax", typeof val === "number" ? val : null)
                  }
                  disabled={job.salaryType === "Negotiable"}
                  placeholder={job.salaryType === "Negotiable" ? "Negotiable" : undefined}
                  error={errors.salaryMax}
                />
                <Select
                  label="Salary Type"
                  data={["Hourly", "Monthly", "Yearly", "Negotiable"]}
                  value={job.salaryType ?? null}
                  onChange={(val) => {
                    updateField("salaryType", val ?? "");
                    if (val === "Negotiable") {
                      updateField("salaryMin", null);
                      updateField("salaryMax", null);
                    }
                  }}
                  error={errors.salaryType}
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
                error={errors.description}
              />

              <Stack gap="xs">
                <Text size="sm" fw={500}>Job Images</Text>
                <Text size="xs" c="dimmed">
                  Choose photos from your company gallery to feature on this job post.
                </Text>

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
                          onClick={() => removeSelectedImage(imgPath)}
                        >
                          <IconTrash size={12} />
                        </ActionIcon>
                      </div>
                    ))}
                  </Group>
                )}

                <Button
                  variant="light"
                  color="green"
                  leftSection={<IconPhoto size={16} />}
                  onClick={() => setPickerOpened(true)}
                  disabled={job.images.length >= 6}
                  style={{ alignSelf: "flex-start" }}
                >
                  {job.images.length >= 6
                    ? "Maximum 6 photos selected"
                    : "Choose from Company Photos"}
                </Button>
              </Stack>

              <CompanyImagePicker
                opened={pickerOpened}
                onClose={() => setPickerOpened(false)}
                images={companyImages}
                initialSelected={job.images}
                onConfirm={(selected) => updateField("images", selected)}
              />
            </Stack>
          </Paper>

          {job.images && job.images.length > 0 && (
            <Paper shadow="sm" radius="md" withBorder p="md" mt="xl">
              {(() => {
                const imgs = job.images;
                const count = imgs.length;

                const renderImg = (img: string, index: number, height: number, span?: number, overlay?: number) => (
                  <Box
                    key={img}
                    style={{
                      position: "relative",
                      cursor: "pointer",
                      borderRadius: 8,
                      overflow: "hidden",
                      gridColumn: `span ${span || 1}`,
                    }}
                    onClick={() => setLightboxIndex(index)}
                  >
                    <img
                      src={`http://localhost:5000${img}`}
                      alt={`Photo ${index + 1}`}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />

                    {overlay && overlay > 0 && (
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
                        +{overlay}
                      </Box>
                    )}
                  </Box>
                );

                if (count === 1) {
                  return renderImg(imgs[0], 0, 400);
                }

                if (count === 2) {
                  return (
                    <SimpleGrid cols={2} spacing="sm">
                      {imgs.map((img, i) => renderImg(img, i, 300))}
                    </SimpleGrid>
                  );
                }

                if (count === 3) {
                  return (
                    <SimpleGrid cols={3} spacing="sm">
                      {imgs.map((img, i) => renderImg(img, i, 260))}
                    </SimpleGrid>
                  );
                }

                if (count === 4) {
                  return (
                    <SimpleGrid cols={2} spacing="sm">
                      {imgs.map((img, i) => renderImg(img, i, 220))}
                    </SimpleGrid>
                  );
                }

                const visibleRest = imgs.slice(1, 5);
                const extraCount = count - 5;

                return (
                  <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                    {renderImg(imgs[0], 0, 300, 2)}
                    {visibleRest.map((img, i) =>
                      renderImg(img, i + 1, 145, undefined, i === visibleRest.length - 1 ? extraCount : undefined)
                    )}
                  </SimpleGrid>
                );
              })()}
            </Paper>
          )}

          {lightboxIndex !== null && job.images && (
            <Box
              style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0,0,0,0.9)",
                zIndex: 1000,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              onClick={() => setLightboxIndex(null)}
            >
              <ActionIcon
                variant="subtle"
                color="gray.0"
                size="xl"
                style={{
                  position: "absolute",
                  top: 20,
                  right: 20,
                  zIndex: 2,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(null);
                }}
              >
                <IconX size={28} />
              </ActionIcon>

              <ActionIcon
                variant="subtle"
                color="gray.0"
                size="xl"
                style={{
                  position: "absolute",
                  left: 20,
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 2,
                }}
                onClick={(e) => {
                  e.stopPropagation();

                  setLightboxIndex((prev) =>
                    prev !== null
                      ? (prev - 1 + job.images.length) % job.images.length
                      : prev
                  );
                }}
              >
                <IconChevronLeft size={32} />
              </ActionIcon>

              <ActionIcon
                variant="subtle"
                color="gray.0"
                size="xl"
                style={{
                  position: "absolute",
                  right: 20,
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 2,
                }}
                onClick={(e) => {
                  e.stopPropagation();

                  setLightboxIndex((prev) =>
                    prev !== null
                      ? (prev + 1) % job.images.length
                      : prev
                  );
                }}
              >
                <IconChevronRight size={32} />
              </ActionIcon>

              <img
                src={`http://localhost:5000${job.images[lightboxIndex]}`}
                alt={`Photo ${lightboxIndex + 1}`}
                style={{
                  maxWidth: "85%",
                  maxHeight: "85%",
                  objectFit: "contain",
                }}
                onClick={(e) => e.stopPropagation()}
              />

              <Text
                style={{
                  position: "absolute",
                  bottom: 20,
                  color: "white",
                }}
                size="sm"
              >
                {lightboxIndex + 1} / {job.images.length}
              </Text>
            </Box>
          )}

          {/* Skills — grouped by category, one section per category (same editor as AdminJobCreate) */}
          <Paper p="xl" radius="md" withBorder bg="white" mt="xl">
            <Title order={3} mb="md">Required Skills</Title>

            {loadingSkills ? (
              <Loader size="sm" />
            ) : (
              <Stack gap="md">
                {sections.map((section) => {
                  const category = skillCategories.find((c) => c.id === section.skillCategoryId);
                  const categoryKeys = category?.keys ?? [];
                  const usedKeyIds = section.skills.map((sk) => sk.skillKeyId);

                  return (
                    <Card key={section.tempId} shadow="xs" padding="md" radius="md" withBorder>
                      <Group justify="space-between" align="center" mb="sm">
                        <Text fw={600}>{category?.name ?? "Unknown category"}</Text>
                        <ActionIcon
                          color="red"
                          variant="subtle"
                          size="sm"
                          onClick={() => removeCategorySection(section.tempId)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Group>

                      <Stack gap="xs">
                        {section.skills.map((skillRow) => (
                          <Group key={skillRow.tempId} grow align="flex-end">
                            <Select
                              label="Skill"
                              placeholder="Select skill"
                              data={categoryKeys
                                .filter(
                                  (k) => k.id === skillRow.skillKeyId || !usedKeyIds.includes(k.id)
                                )
                                .map((k) => ({ value: String(k.id), label: k.name }))}
                              value={skillRow.skillKeyId ? String(skillRow.skillKeyId) : null}
                              onChange={(val) =>
                                updateSkillRow(section.tempId, skillRow.tempId, {
                                  skillKeyId: val ? Number(val) : null,
                                })
                              }
                            />
                            <Select
                              label="Importance"
                              placeholder="Select importance"
                              data={[
                                { value: "Required", label: "Required" },
                                { value: "Preferred", label: "Preferred" },
                              ]}
                              value={skillRow.importanceLevel || null}
                              onChange={(val) =>
                                updateSkillRow(section.tempId, skillRow.tempId, {
                                  importanceLevel: val ?? "",
                                })
                              }
                            />
                            <ActionIcon
                              color="red"
                              variant="subtle"
                              onClick={() => removeSkillRow(section.tempId, skillRow.tempId)}
                            >
                              <IconTrash size={16} />
                            </ActionIcon>
                          </Group>
                        ))}
                      </Stack>

                      <Button
                        variant="light"
                        size="xs"
                        mt="sm"
                        leftSection={<IconPlus size={14} />}
                        onClick={() => addSkillRow(section.tempId)}
                        disabled={
                          categoryKeys.length === 0 ||
                          categoryKeys.every((k) => usedKeyIds.includes(k.id))
                        }
                      >
                        Add Skill
                      </Button>
                    </Card>
                  );
                })}

                {sections.length === 0 && (
                  <Text size="sm" c="dimmed">No skill categories added yet.</Text>
                )}

                <Select
                  placeholder="+ Add Category"
                  data={availableCategories.map((c) => ({ value: String(c.id), label: c.name }))}
                  value={null}
                  onChange={(val) => val && addCategorySection(Number(val))}
                  disabled={availableCategories.length === 0}
                />
              </Stack>
            )}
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
                <Title order={3}>About Company</Title>
                <Divider my="md" />

                {/* Company Logo & Name */}
                <Group gap="sm" mb="md">
                  <Avatar
                    src={
                      job.logo
                        ? job.logo.startsWith("http")
                          ? job.logo
                          : `http://localhost:5000${job.logo}`
                        : undefined
                    }
                    alt={companyName}
                    radius="md"
                    size="lg"
                    color="blue"
                  >
                    {companyName.slice(0, 2).toUpperCase()}
                  </Avatar>

                  <div>
                    <Text fw={600} size="md">
                      {companyName}
                    </Text>

                    {job.companyPhone && (
                      <Group gap={4} wrap="nowrap">
                        <IconPhone size={14} color="var(--mantine-color-dimmed)" />
                        <Text size="xs" c="dimmed">
                          {job.companyPhone}
                        </Text>
                      </Group>
                    )}
                  </div>
                </Group>

                {/* Post Duration */}
                <Text size="sm" c="dimmed">
                  Post duration:{" "}
                  {job.startDate
                    ? new Date(job.startDate).toLocaleDateString()
                    : job.createdAt
                    ? new Date(job.createdAt).toLocaleDateString()
                    : "N/A"}{" "}
                  ~{" "}
                  {job.endDate
                    ? new Date(job.endDate).toLocaleDateString()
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