import { useEffect, useState, useMemo } from "react";
import {
  Card,
  Text,
  Title,
  Stack,
  Group,
  Button,
  Paper,
  Container,
  TextInput,
  Textarea,
  NumberInput,
  ActionIcon,
  AppShell,
  SegmentedControl,
  Select,
  Loader,
} from "@mantine/core";
import { useNavigate } from "react-router-dom";
import { IconTrash, IconPlus, IconPhoto } from "@tabler/icons-react";
import { useRequireAdmin, isChiefAdminUser } from "../utils/adminCheck";
import { getJobGroups } from "../services/authService";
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

interface PropertySection {
  tempId: string;
  jobPropertyKey: string;
  body: string;
}

interface JobFormValues {
  title: string;
  company: string;
  location: string;
  type: string;
  jobGroup: string;
  salaryMin: number | undefined;
  salaryMax: number | undefined;
  startDate: string;
  endDate: string;
  salaryType: string;
  description: string;
}

interface JobFormErrors {
  title?: string | null;
  company?: string | null;
  location?: string | null;
  type?: string | null;
  jobGroup?: string | null;
  salaryMin?: string | null;
  salaryMax?: string | null;
  salaryType?: string | null;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

interface CompanyOption {
  id: number;
  name: string;
}

function validateJobForm(values: JobFormValues): JobFormErrors {
  const errors: JobFormErrors = {};

  if (!values.title.trim()) errors.title = "Job title is required.";
  if (!values.company.trim()) errors.company = "Company is required.";
  if (!values.location.trim()) errors.location = "Location is required.";
  if (!values.type) errors.type = "Employment type is required.";
  if (!values.jobGroup.trim()) errors.jobGroup = "Job group is required.";
  if (!values.salaryType) errors.salaryType = "Salary type is required.";

  if (values.salaryMin === undefined) {
    errors.salaryMin = "Minimum salary is required.";
  }
  if (values.salaryMax === undefined) {
    errors.salaryMax = "Maximum salary is required.";
  }
  if (
    values.salaryMin !== undefined &&
    values.salaryMax !== undefined &&
    values.salaryMin > values.salaryMax
  ) {
    errors.salaryMax = "Maximum salary must be greater than or equal to minimum.";
  }

  if (!values.description.trim()) errors.description = "Description is required.";

  const todayStr = new Date().toISOString().slice(0, 10);

  if (!values.startDate) {
    errors.startDate = "Start date is required.";
  } else if (values.startDate < todayStr) {
    errors.startDate = "Start date cannot be in the past.";
  }

  if (!values.endDate) {
    errors.endDate = "End date is required.";
  } else if (values.endDate < todayStr) {
    errors.endDate = "End date cannot be in the past.";
  } else if (values.startDate && values.endDate < values.startDate) {
    errors.endDate = "End date cannot be before the start date.";
  }

  return errors;
}

function AdminJobCreate() {
  const navigate = useNavigate();
  const currentAdmin = useRequireAdmin();

  const todayStr = new Date().toISOString().slice(0, 10);

  const isChief = useMemo(() => {
    if (!currentAdmin) return false;
    return isChiefAdminUser(currentAdmin) || currentAdmin.companyId === 0;
  }, [currentAdmin]);

  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [type, setType] = useState("");
  const [jobGroup, setJobGroup] = useState("");
  const [jobGroupMode, setJobGroupMode] = useState<"existing" | "new">("existing");
  const [allJobs, setAllJobs] = useState<{ company: string | null; jobGroup: string | null }[]>([]);
  const [salaryMin, setSalaryMin] = useState<number | undefined>();
  const [salaryMax, setSalaryMax] = useState<number | undefined>();
  const [salaryType, setSalaryType] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState("");
  const [properties, setProperties] = useState<PropertySection[]>([]);

  // Grouped skill sections: one entry per category, each holding its own skill rows
  const [sections, setSections] = useState<CategorySection[]>([]);

  const [skillCategories, setSkillCategories] = useState<SkillCategoryWithKeys[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<JobFormErrors>({});

  const [companyName, setCompanyName] = useState<string>("");
  const [companyImages, setCompanyImages] = useState<string[]>([]);
  const [companyLocations, setCompanyLocations] = useState<any[]>([]);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [pickerOpened, setPickerOpened] = useState(false);
  const [dbJobGroups, setDbJobGroups] = useState<string[]>([]);

  useEffect(() => {
    if (!currentAdmin?.companyId) return;
    fetch(`http://localhost:5000/api/companies/${currentAdmin.companyId}`)
      .then((res) => res.json())
      .then((data: any) => {
        setCompanyName(data.name || "");
        setCompanyImages(data.images || []);
        setCompanyLocations(data.locations || []);
      })
      .catch((err) => console.log(err));

    getJobGroups(currentAdmin.companyId)
      .then((groups) => setDbJobGroups(groups))
      .catch((err) => console.log(err));
  }, [currentAdmin]);

  useEffect(() => {
    fetch("http://localhost:5000/api/jobs")
      .then((res) => res.json())
      .then((data: { company: string | null; jobGroup: string | null }[]) =>
        setAllJobs(data.map((j) => ({ company: j.company, jobGroup: j.jobGroup })))
      )
      .catch((err) => console.log(err));
  }, []);

  useEffect(() => {
    fetch("http://localhost:5000/api/skills")
      .then((res) => res.json())
      .then((data: SkillCategoryWithKeys[]) => setSkillCategories(data))
      .catch((err) => console.log(err))
      .finally(() => setLoadingSkills(false));
  }, []);

  const [companies, setCompanies] = useState<CompanyOption[]>([]);

  useEffect(() => {
    fetch("http://localhost:5000/api/companies")
      .then((res) => res.json())
      .then((data: CompanyOption[]) => setCompanies(data))
      .catch((err) => console.log(err));
  }, []);

  const addProperty = () => {
    setProperties((prev) => [
      ...prev,
      { tempId: `p-${Date.now()}`, jobPropertyKey: "", body: "" },
    ]);
  };

  const updateProperty = (tempId: string, field: "jobPropertyKey" | "body", value: string) => {
    setProperties((prev) =>
      prev.map((p) => (p.tempId === tempId ? { ...p, [field]: value } : p))
    );
  };

  const removeProperty = (tempId: string) => {
    setProperties((prev) => prev.filter((p) => p.tempId !== tempId));
  };

  // --- Grouped skill section helpers ---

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
                { tempId: `sk-${Date.now()}`, skillKeyId: null, importanceLevel: "" },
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

  const companyJobGroups = useMemo(() => {
    const set = new Set<string>();
    dbJobGroups.forEach((g) => set.add(g));
    allJobs.forEach((j) => {
      if (
        j.jobGroup &&
        j.company &&
        j.company.trim().toLowerCase() === companyName.trim().toLowerCase()
      ) {
        set.add(j.jobGroup);
      }
    });

    const all = Array.from(set).sort();
    if (!isChief && currentAdmin?.assignedJobGroups && currentAdmin.assignedJobGroups.length > 0) {
      return all.filter((g) => currentAdmin.assignedJobGroups!.includes(g));
    }
    return all;
  }, [dbJobGroups, allJobs, companyName, currentAdmin, isChief]);

  const handleSave = async () => {
    const clientErrors = validateJobForm({
      title,
      company: companyName,
      location,
      type,
      jobGroup,
      salaryMin,
      salaryMax,
      salaryType,
      description,
      startDate,
      endDate,
    });

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      // Flatten grouped sections back into individual rows for the API,
      // dropping any incomplete rows (no skill or importance chosen yet).
      const flattenedSkills = sections.flatMap((section) =>
        section.skills
          .filter((sk) => sk.skillKeyId !== null && sk.importanceLevel)
          .map((sk) => ({
            skillCategoryId: section.skillCategoryId,
            skillKeyId: sk.skillKeyId,
            importanceLevel: sk.importanceLevel,
          }))
      );

      const payload = {
        title,
        company: companyName,
        location,
        type,
        jobGroup,
        startDate,
        endDate,
        salaryMin: salaryMin ?? null,
        salaryMax: salaryMax ?? null,
        salaryType,
        description,
        images: selectedImages,
        properties: properties.map((p) => ({
          jobPropertyKey: p.jobPropertyKey,
          body: p.body,
        })),
        skills: flattenedSkills,
      };

      const res = await fetch("http://localhost:5000/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Create failed");
      navigate("/dashboard");
    } catch (err) {
      console.log(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell header={{ height: 70 }} padding="md">
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Text fw={800} size="xl">
              Post New Job
            </Text>
            <Group>
              <Button variant="subtle" onClick={() => navigate("/dashboard")}>
                Cancel
              </Button>
              <Button color="green" loading={saving} onClick={handleSave}>
                Publish Job
              </Button>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      <AppShell.Main bg="gray.0">
        <Container size="lg" py="xl">
          <Paper shadow="sm" radius="md" withBorder p="lg">
            <Stack gap="md">
              <TextInput
                label="Job Title"
                value={title}
                onChange={(e) => {
                  setTitle(e.currentTarget.value);
                  if (errors.title) setErrors({ ...errors, title: null });
                }}
                error={errors.title}
                required
              />
              <TextInput label="Company" value={companyName || "Loading..."} disabled />
              <Select
                label="Location"
                placeholder="Select a branch location"
                data={companyLocations.map((loc, index) => {
                  const title = loc.title || `Branch ${index + 1}`;
                  const address = loc.displayAddress || loc.address || "No address specified";
                  return {
                    value: `${title}, ${address}`,
                    label: `${title} - ${address}`
                  };
                })}
                value={location || null}
                onChange={(val) => {
                  setLocation(val ?? "");
                  if (errors.location) setErrors({ ...errors, location: null });
                }}
                error={errors.location}
                searchable
                required
              />
              <Select
                label="Employment Type"
                placeholder="Select type"
                data={["Full-time", "Part-time", "Contract", "Internship", "Freelance"]}
                value={type || null}
                onChange={(val) => {
                  setType(val ?? "");
                  if (errors.type) setErrors({ ...errors, type: null });
                }}
                error={errors.type}
                required
              />

              {isChief ? (
                <Stack gap={4}>
                  <Group justify="space-between">
                    <Text size="sm" fw={500}>Job Group</Text>
                    <SegmentedControl
                      size="xs"
                      value={jobGroupMode}
                      onChange={(val) => {
                        setJobGroupMode(val as "existing" | "new");
                        setJobGroup("");
                        if (errors.jobGroup) setErrors({ ...errors, jobGroup: null });
                      }}
                      data={[
                        { label: "Existing", value: "existing" },
                        { label: "New", value: "new" },
                      ]}
                    />
                  </Group>
                  {jobGroupMode === "existing" ? (
                    <Select
                      placeholder={companyJobGroups.length ? "Select group" : "No groups yet for this company"}
                      data={companyJobGroups}
                      value={jobGroup || null}
                      onChange={(val) => {
                        setJobGroup(val ?? "");
                        if (errors.jobGroup) setErrors({ ...errors, jobGroup: null });
                      }}
                      disabled={companyJobGroups.length === 0}
                      error={errors.jobGroup}
                    />
                  ) : (
                    <TextInput
                      placeholder="e.g. IT, Driver, Office"
                      value={jobGroup}
                      onChange={(e) => {
                        setJobGroup(e.currentTarget.value);
                        if (errors.jobGroup) setErrors({ ...errors, jobGroup: null });
                      }}
                      error={errors.jobGroup}
                    />
                  )}
                </Stack>
              ) : (
                <Select
                  label="Job Group"
                  placeholder={companyJobGroups.length ? "Select group" : "No assigned groups for your account"}
                  data={companyJobGroups}
                  value={jobGroup || null}
                  onChange={(val) => {
                    setJobGroup(val ?? "");
                    if (errors.jobGroup) setErrors({ ...errors, jobGroup: null });
                  }}
                  disabled={companyJobGroups.length === 0}
                  error={errors.jobGroup}
                  required
                />
              )}

              <Select
                label="Salary Type"
                placeholder="Select salary type"
                data={["Hourly", "Monthly", "Yearly"]}
                value={salaryType || null}
                onChange={(val) => {
                  setSalaryType(val ?? "");
                  if (errors.salaryType) setErrors({ ...errors, salaryType: null });
                }}
                error={errors.salaryType}
                required
              />

              <Group grow align="flex-start">
                <TextInput
                  type="date"
                  label="Start Date"
                  value={startDate}
                  min={todayStr}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    setStartDate(val);
                    if (endDate && endDate < val) setEndDate("");
                    if (errors.startDate) setErrors({ ...errors, startDate: null });
                  }}
                  error={errors.startDate}
                  required
                />
                <TextInput
                  type="date"
                  label="End Date"
                  value={endDate}
                  min={startDate || todayStr}
                  onChange={(e) => {
                    setEndDate(e.currentTarget.value);
                    if (errors.endDate) setErrors({ ...errors, endDate: null });
                  }}
                  error={errors.endDate}
                  required
                />
              </Group>

              <Group grow align="flex-start">
                <NumberInput
                  label="Salary Min"
                  value={salaryMin}
                  onChange={(val) => {
                    setSalaryMin(typeof val === "number" ? val : undefined);
                    if (errors.salaryMin) setErrors({ ...errors, salaryMin: null });
                  }}
                  error={errors.salaryMin}
                  required
                />
                <NumberInput
                  label="Salary Max"
                  value={salaryMax}
                  onChange={(val) => {
                    setSalaryMax(typeof val === "number" ? val : undefined);
                    if (errors.salaryMax) setErrors({ ...errors, salaryMax: null });
                  }}
                  error={errors.salaryMax}
                  required
                />
              </Group>

              <Textarea
                label="Description"
                autosize
                minRows={3}
                value={description}
                onChange={(e) => {
                  setDescription(e.currentTarget.value);
                  if (errors.description) setErrors({ ...errors, description: null });
                }}
                error={errors.description}
                required
              />

              <Stack gap="xs">
                <Text size="sm" fw={500}>Job Images</Text>
                <Text size="xs" c="dimmed">
                  Choose photos from your company gallery to feature on this job post.
                </Text>

                {selectedImages.length > 0 && (
                  <Group gap="sm" wrap="wrap">
                    {selectedImages.map((img) => (
                      <div key={img} style={{ position: "relative" }}>
                        <img
                          src={`http://localhost:5000${img}`}
                          alt="selected"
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
                          onClick={() =>
                            setSelectedImages((prev) => prev.filter((i) => i !== img))
                          }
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
                  disabled={selectedImages.length >= 6}
                  style={{ alignSelf: "flex-start" }}
                >
                  {selectedImages.length >= 6
                    ? "Maximum 6 photos selected"
                    : "Choose from Company Photos"}
                </Button>
              </Stack>

              <CompanyImagePicker
                opened={pickerOpened}
                onClose={() => setPickerOpened(false)}
                images={companyImages}
                initialSelected={selectedImages}
                onConfirm={(selected) => setSelectedImages(selected)}
              />
            </Stack>
          </Paper>

          {/* Job Detail Sections */}
          <Paper p="xl" radius="md" withBorder bg="white" mt="xl">
            <Group justify="space-between" mb="md">
              <Title order={3}>Job Details Sections</Title>
              <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={addProperty}>
                Add Section
              </Button>
            </Group>

            <Stack gap="md">
              {properties.map((prop) => (
                <Card key={prop.tempId} shadow="xs" padding="md" radius="md" withBorder>
                  <Group justify="space-between" align="flex-start" mb="xs">
                    <TextInput
                      placeholder="Section title (e.g. Requirements)"
                      value={prop.jobPropertyKey}
                      onChange={(e) => updateProperty(prop.tempId, "jobPropertyKey", e.currentTarget.value)}
                      flex={1}
                      mr="sm"
                    />
                    <ActionIcon color="red" variant="subtle" onClick={() => removeProperty(prop.tempId)}>
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Group>
                  <Textarea
                    placeholder="Content"
                    autosize
                    minRows={2}
                    value={prop.body}
                    onChange={(e) => updateProperty(prop.tempId, "body", e.currentTarget.value)}
                  />
                </Card>
              ))}
              {properties.length === 0 && (
                <Text size="sm" c="dimmed">No sections yet. Click "Add Section" to create one.</Text>
              )}
            </Stack>
          </Paper>

          {/* Skills — grouped by category, one section per category */}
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
                        disabled={categoryKeys.length === 0 || 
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
        </Container>
      </AppShell.Main>
    </AppShell>
  );
}

export default AdminJobCreate;