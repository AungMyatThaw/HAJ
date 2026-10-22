import { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  Text,
  Title,
  Stack,
  Group,
  SimpleGrid,
  Grid,
  Button,
  Paper,
  Container,
  TextInput,
  NumberInput,
  ActionIcon,
  Select,
  Loader,
  Menu,
} from "@mantine/core";
import {
  IconTrash,
  IconPlus,
  IconPhoto,
  IconEye,
  IconArrowUp,
  IconArrowDown,
  IconArrowLeft,
} from "@tabler/icons-react";
import { useRequireAdmin } from "../utils/adminCheck";
import { getMinimumSalary } from "../utils/salaryRules";
import { getJobGroups } from "../services/authService";
import AdminSiteHeader from "../components/AdminSiteHeader";
import CompanyImagePicker from "../components/CompanyImagePicker";
import CountrySelect from "../components/CountrySelect";
import RichTextarea from "../components/RichTextarea";
import defaultSectionTitles from "../data/jobSectionTitles.json";
import type { JobDetail, JobPropertyRow } from "../types/job";

interface SkillCategoryWithKeys {
  id: number;
  name: string;
  keys: { id: number; name: string }[];
}

interface SkillRow {
  tempId: string;
  skillKeyId: number | null;
  importanceLevel: string;
}

interface CategorySection {
  tempId: string;
  skillCategoryId: number | null;
  skills: SkillRow[];
}

interface JobFormErrors {
  title?: string | null;
  location?: string | null;
  countryCode?: string | null;
  type?: string | null;
  jobGroup?: string | null;
  salaryMin?: string | null;
  salaryMax?: string | null;
  salaryType?: string | null;
  description?: string | null;
  requirements?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

function validateEditJobForm(job: JobDetail, requirements: string): JobFormErrors {
  const errors: JobFormErrors = {};

  if (!job.title?.trim()) errors.title = "Job title is required.";
  if (!job.location?.trim()) errors.location = "Location is required.";
  if (!job.countryCode) errors.countryCode = "Country is required.";
  if (!job.type) errors.type = "Employment type is required.";
  if (!job.salaryType) errors.salaryType = "Salary type is required.";

  if (job.salaryType !== "Negotiable") {
    if (job.salaryMin === null || job.salaryMin === undefined) {
      errors.salaryMin = "Minimum salary is required.";
    }
    if (job.salaryMax === null || job.salaryMax === undefined) {
      errors.salaryMax = "Maximum salary is required.";
    }
    if (
      job.salaryMin !== null &&
      job.salaryMin !== undefined &&
      job.salaryMax !== null &&
      job.salaryMax !== undefined &&
      job.salaryMin >= job.salaryMax
    ) {
      errors.salaryMax = "Maximum salary must be greater than minimum salary.";
    }

    // Minimum wage check for this currency + salary type. getMinimumSalary
    // returns null when there is no rule (e.g. a currency we don't check yet).
    // The message goes under Salary Min only: max must already be greater than
    // min, so if min passes, max passes too.
    const currency = job.currency || "MMK";
    const salaryType = job.salaryType ?? "";
    const minimum = getMinimumSalary(currency, salaryType);
    if (
      minimum !== null &&
      job.salaryMin !== null &&
      job.salaryMin !== undefined &&
      job.salaryMin < minimum
    ) {
      errors.salaryMin = `Minimum ${salaryType.toLowerCase()} salary for ${currency} is ${minimum.toLocaleString("en-US")}.`;
    }
  }

  const cleanDesc = (job.description || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  if (!cleanDesc) errors.description = "Description is required.";

  const cleanReq = (requirements || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  if (!cleanReq) errors.requirements = "Job requirements are required.";

  return errors;
}

function scrollToFirstError(clientErrors: JobFormErrors) {
  const FIELD_ORDER: (keyof JobFormErrors)[] = [
    "title",
    "location",
    "countryCode",
    "type",
    "jobGroup",
    "salaryType",
    "startDate",
    "endDate",
    "salaryMin",
    "salaryMax",
    "description",
    "requirements",
  ];

  const firstErrorKey = FIELD_ORDER.find((key) => Boolean(clientErrors[key]));
  if (!firstErrorKey) return;

  setTimeout(() => {
    const el = document.getElementById(`field-${firstErrorKey}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const focusable =
        el.tagName === "INPUT" || el.tagName === "TEXTAREA"
          ? el
          : el.querySelector<HTMLInputElement | HTMLTextAreaElement>(
              "input, textarea, [contenteditable='true']"
            );
      if (focusable) {
        focusable.focus();
      }
    }
  }, 100);
}

function AdminJobDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const admin = useRequireAdmin();
  const locationState = useLocation();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [requirements, setRequirements] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [errors, setErrors] = useState<JobFormErrors>({});
  // Error message returned by the server when saving fails
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [companyImages, setCompanyImages] = useState<string[]>([]);
  const [companyLocations, setCompanyLocations] = useState<
    { title?: string; displayAddress?: string; address?: string }[]
  >([]);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [companyPhone, setCompanyPhone] = useState<string | null>(null);
  const [companyURL, setCompanyURL] = useState<string | null>(null);
  const [pickerOpened, setPickerOpened] = useState(false);
  const [dbJobGroups, setDbJobGroups] = useState<string[]>([]);

  // Grouped skill sections, same shape as AdminJobCreate
  const [sections, setSections] = useState<CategorySection[]>([]);
  const [skillCategories, setSkillCategories] = useState<SkillCategoryWithKeys[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [skillsHydrated, setSkillsHydrated] = useState(false);
  const draftRef = useRef<any>(null);

  const applyDraftData = (draft: any, base?: JobDetail) => {
    if (!draft) return;
    draftRef.current = draft;
    const draftJob = draft.job || draft;
    setJob((prev) => {
      const current = base || prev;
      if (!current) return draftJob;
      return {
        ...current,
        ...draftJob,
        properties: draftJob.properties !== undefined ? draftJob.properties : current.properties,
        images: draftJob.images !== undefined ? draftJob.images : current.images,
      };
    });
    if (draft.requirements !== undefined) {
      setRequirements(draft.requirements);
    } else if (draftJob.requirements !== undefined) {
      setRequirements(draftJob.requirements);
    }
    if (draft.sections) {
      setSections(draft.sections);
      setSkillsHydrated(true);
    }
  };

  // Fetch initial job details
  useEffect(() => {
    if (!id) return;

    let initialDraft: any = null;
    try {
      const stateDraft =
        (locationState.state as any)?.draft ||
        (locationState.state as any)?.editDraft;
      const sessionDraftStr = sessionStorage.getItem(`admin_job_edit_draft_${id}`);
      const sessionDraft = sessionDraftStr ? JSON.parse(sessionDraftStr) : null;
      initialDraft = stateDraft || sessionDraft;
    } catch {}

    if (initialDraft) {
      draftRef.current = initialDraft;
    }

    fetch(`http://localhost:5000/api/jobs/${id}?admin=true`)
      .then((res) => res.json())
      .then((data: JobDetail) => {
        const activeDraft = draftRef.current;
        if (activeDraft) {
          applyDraftData(activeDraft, { ...data, currency: data.currency || "MMK" });
        } else {
          setJob({ ...data, currency: data.currency || "MMK" });
          setRequirements(data.requirements || "");
        }
        setLoading(false);
      })
      .catch(() => {
        if (draftRef.current) {
          applyDraftData(draftRef.current);
        }
        setLoading(false);
      });
  }, [id]);

  // Load company info
  useEffect(() => {
    const targetCompanyId = admin?.companyId;
    if (!targetCompanyId) return;

    fetch(`http://localhost:5000/api/companies/${targetCompanyId}`)
      .then((res) => res.json())
      .then((data) => {
        setCompanyImages(data.images || []);
        setCompanyLocations(data.locations || []);
        setCompanyLogo(data.logo || null);
        setCompanyPhone(data.phoneNumber || data.companyPhone || null);
        setCompanyURL(data.companyURL || null);
      })
      .catch((err) => console.log(err));

    getJobGroups(targetCompanyId)
      .then((groups) => setDbJobGroups(groups))
      .catch((err) => console.log(err));
  }, [admin?.companyId]);

  // Load skill categories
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

  // Rehydrate the grouped sections editor from job.skillSets once both job & skills are loaded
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

  // Rehydrate draft if returning from preview
  useEffect(() => {
    if (!id) return;
    try {
      const stateDraft =
        (locationState.state as any)?.draft ||
        (locationState.state as any)?.editDraft;
      if (stateDraft) {
        applyDraftData(stateDraft);
      }
    } catch {}
  }, [id, locationState.state]);

  const updateField = <K extends keyof JobDetail>(
    field: K,
    value: JobDetail[K]
  ) => {
    setJob((prev) => (prev ? { ...prev, [field]: value } : prev));
    if (errors[field as keyof JobFormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
    if (field === "salaryMin" && errors.salaryMax) {
      setErrors((prev) => ({ ...prev, salaryMax: null }));
    }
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

  const addProperty = (sectionTitle: string = "") => {
    setJob((prev) => {
      if (!prev) return prev;
      const newProp: JobPropertyRow = {
        id: -Date.now(),
        jobPostId: prev.id,
        jobPropertyKey: sectionTitle,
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
    setJob((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        images: (prev.images || []).filter((img) => img !== imgPath),
      };
    });
  };

  // Grouped skill section helpers
  const addCategorySection = (skillCategoryId: number) => {
    const cat = skillCategories.find((c) => c.id === skillCategoryId);
    const firstKeyId = cat?.keys[0]?.id ?? null;
    setSections((prev) => [
      ...prev,
      {
        tempId: `sec-${Date.now()}`,
        skillCategoryId,
        skills: firstKeyId
          ? [{ tempId: `sk-${Date.now()}`, skillKeyId: firstKeyId, importanceLevel: "Required" }]
          : [],
      },
    ]);
  };

  const removeCategorySection = (sectionTempId: string) => {
    setSections((prev) => prev.filter((s) => s.tempId !== sectionTempId));
  };

  const addSkillRow = (sectionTempId: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.tempId !== sectionTempId) return s;
        const cat = skillCategories.find((c) => c.id === s.skillCategoryId);
        const usedKeyIds = s.skills.map((sk) => sk.skillKeyId);
        const nextKey = cat?.keys.find((k) => !usedKeyIds.includes(k.id));
        return {
          ...s,
          skills: [
            ...s.skills,
            {
              tempId: `sk-${Date.now()}`,
              skillKeyId: nextKey?.id ?? null,
              importanceLevel: "Required",
            },
          ],
        };
      })
    );
  };

  const updateSkillRow = (
    sectionTempId: string,
    skillTempId: string,
    patch: Partial<SkillRow>
  ) => {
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

  const availableCategories = useMemo(() => {
    const usedIds = sections.map((s) => s.skillCategoryId);
    return skillCategories.filter((c) => !usedIds.includes(c.id));
  }, [skillCategories, sections]);

  // Section titles from JSON not yet added
  const availableSectionTitles = useMemo(() => {
    const existing = (job?.properties || []).map((p) => p.jobPropertyKey.trim().toLowerCase());
    return (defaultSectionTitles as string[]).filter((t) => !existing.includes(t.toLowerCase()));
  }, [job?.properties]);

  const locationOptions = useMemo(() => {
    const options = companyLocations.map((loc, index) => {
      const bTitle = loc.title || `Branch ${index + 1}`;
      const address = loc.displayAddress || loc.address || "No address specified";
      const value = `${bTitle}, ${address}`;
      return {
        value,
        label: `${bTitle} - ${address}`,
      };
    });
    if (job?.location && !options.some((opt) => opt.value === job.location)) {
      options.unshift({ value: job.location, label: job.location });
    }
    return options;
  }, [companyLocations, job?.location]);

  const companyJobGroups = useMemo(() => {
    const set = new Set<string>();
    dbJobGroups.forEach((g) => set.add(g));
    if (job?.jobGroup) set.add(job.jobGroup);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dbJobGroups, job?.jobGroup]);

  const handlePreview = () => {
    if (!job) return;

    const clientErrors = validateEditJobForm(job, requirements);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      scrollToFirstError(clientErrors);
      return;
    }
    setErrors({});

    const flattenedSkills = sections.flatMap((section) =>
      section.skills
        .filter((sk) => sk.skillKeyId !== null)
        .map((sk) => ({
          skillCategoryId: section.skillCategoryId,
          skillKeyId: sk.skillKeyId,
          importanceLevel: sk.importanceLevel || "Required",
        }))
    );

    const skillsByCategory = sections
      .map((sec) => {
        const cat = skillCategories.find((c) => c.id === sec.skillCategoryId);
        const catName = cat?.name || "Required Skills";
        const req: string[] = [];
        const pref: string[] = [];
        sec.skills.forEach((sk) => {
          if (!sk.skillKeyId) return;
          const key = cat?.keys.find((k) => k.id === sk.skillKeyId);
          if (!key) return;
          if (sk.importanceLevel?.toLowerCase() === "preferred") {
            pref.push(key.name);
          } else {
            req.push(key.name);
          }
        });
        return { category: catName, required: req, preferred: pref };
      })
      .filter((item) => item.required.length > 0 || item.preferred.length > 0);

    const draftPayload = {
      ...job,
      requirements,
      images: job.images || [],
      properties: job.properties || [],
      skillSets: flattenedSkills,
    };

    const previewJob: JobDetail = {
      ...job,
      id: Number(id),
      requirements,
      company: job.company || companyName,
      logo: companyLogo || job.logo || null,
      companyPhone: companyPhone || job.companyPhone || null,
      companyURL: companyURL || job.companyURL || null,
      images: job.images || [],
      properties: job.properties || [],
      skillsByCategory,
      skillCategories: skillCategories.map((c) => c.name),
    };

    const currentDraft = {
      job: {
        ...job,
        requirements,
      },
      requirements,
      sections,
    };

    try {
      sessionStorage.setItem("job_preview_data", JSON.stringify(previewJob));
      sessionStorage.setItem(
        `admin_job_edit_draft_${id}`,
        JSON.stringify(currentDraft)
      );
    } catch {}

    draftRef.current = currentDraft;

    navigate("/jobs/preview", {
      state: {
        previewJob,
        returnUrl: `/admin/jobs/${id}/edit`,
        isEdit: true,
        jobId: id,
        draftPayload: {
          ...draftPayload,
          sections,
        },
        editDraft: currentDraft,
      },
    });
  };

  const handleSave = async () => {
    if (!job || !id) return;

    const clientErrors = validateEditJobForm(job, requirements);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      scrollToFirstError(clientErrors);
      return;
    }
    setErrors({});
    setSubmitError(null);

    setSaving(true);
    try {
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
        body: JSON.stringify({ ...job, requirements, skillSets: flattenedSkills }),
      });
      if (!res.ok) {
        // Show the server's own message (e.g. the minimum salary error)
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? body?.error ?? "Save failed");
      }
      try {
        sessionStorage.removeItem(`admin_job_edit_draft_${id}`);
        sessionStorage.removeItem("job_preview_data");
      } catch {}
      navigate("/dashboard", { state: { highlightId: job.id, successType: "edit", jobTitle: job.title } });
    } catch (err) {
      console.log(err);
      setSubmitError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        <AdminSiteHeader />
        <Container size="xl" py={100} style={{ display: "flex", justifyContent: "center" }}>
          <Loader size="xl" />
        </Container>
      </Box>
    );

  if (!job)

    return (
      <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        <AdminSiteHeader />
        <Container size="xl" py={100}>
          <Text size="xl" fw={700}>
            Job not found
          </Text>
          <Button mt="md" color="green" onClick={() => navigate("/dashboard")}>
            Back to Dashboard
          </Button>
        </Container>
      </Box>
    );

  const companyName = job.company ?? "Unknown Company";
  console.log("job.location:", JSON.stringify(job.location));
  console.log(
    "branch options:",
    companyLocations.map((loc) => JSON.stringify(loc.displayAddress || loc.address))
  );


  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      {/* Navigation matching Admin Dashboard */}
      <AdminSiteHeader />

      <Container size="md" py={28} style={{ maxWidth: 840 }}>
        <Group justify="space-between" align="center" mb={20} wrap="wrap">
          <Title order={3} fw={700} c="#1E293B" style={{ fontSize: "1.25rem" }}>
            Edit Job
          </Title>
          <Button
            variant="outline"
            className="btn-outline-green"
            size="sm"
            radius="md"
            leftSection={<IconArrowLeft size={16} />}
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/dashboard");
              }
            }}
          >
            Back
          </Button>
        </Group>

        <Stack gap="xl">
          {/* Card 1: Basic Details */}
          <Paper withBorder radius="md" p="xl" bg="#FFFFFF" style={{ borderColor: "#E2E8F0" }}>
            <Text fw={700} size="lg" c="#1E293B" mb="lg">
              Basic Details
            </Text>

            <Stack gap="md">
              <TextInput
                id="field-title"
                label="Job Title"
                placeholder="Senior Software Engineer"
                value={job.title}
                onChange={(e) => updateField("title", e.currentTarget.value)}
                error={errors.title}
                required
                radius="md"
              />

              <TextInput
                id="field-company"
                label="Company"
                value={companyName}
                disabled
                radius="md"
                styles={{ input: { backgroundColor: "#F8FAFC", color: "#64748B" } }}
              />

              <Select
                id="field-location"
                label="Location"
                placeholder="Select a branch location"
                data={locationOptions}
                value={job.location || null}
                onChange={(val) => updateField("location", val ?? "")}
                error={errors.location}
                searchable
                required
                radius="md"
              />

              <CountrySelect
                id="field-countryCode"
                value={job.countryCode ?? null}
                onChange={(code) => updateField("countryCode", code)}
                error={errors.countryCode}
                required
              />

              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                <Select
                  id="field-type"
                  label="Employment Type"
                  placeholder="Select type"
                  data={["Full-time", "Part-time", "Contract", "Internship", "Freelance"]}
                  value={job.type ?? null}
                  onChange={(val) => updateField("type", val ?? "")}
                  error={errors.type}
                  required
                  radius="md"
                />

                <Select
                  id="field-jobGroup"
                  label="Job Group"
                  placeholder={companyJobGroups.length ? "Select group" : "No job groups available"}
                  data={companyJobGroups}
                  value={job.jobGroup ?? null}
                  onChange={(val) => updateField("jobGroup", val ?? "")}
                  searchable
                  radius="md"
                />
              </SimpleGrid>

              <Select
                id="field-salaryType"
                label="Salary Type"
                placeholder="Select salary type"
                data={["Hourly", "Monthly", "Yearly", "Negotiable"]}
                value={job.salaryType ?? null}
                onChange={(val) => {
                  const newType = val ?? "";
                  updateField("salaryType", newType);
                  if (newType === "Negotiable") {
                    updateField("salaryMin", null);
                    updateField("salaryMax", null);
                    setErrors((prev) => ({
                      ...prev,
                      salaryType: null,
                      salaryMin: null,
                      salaryMax: null,
                    }));
                  } else {
                    // Clear stale salary errors: the minimum depends on the type
                    setErrors((prev) => ({
                      ...prev,
                      salaryType: null,
                      salaryMin: null,
                      salaryMax: null,
                    }));
                  }
                }}
                error={errors.salaryType}
                required
                radius="md"
              />

              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                <TextInput
                  id="field-startDate"
                  type="date"
                  label="Start Date"
                  value={job.startDate ? job.startDate.slice(0, 10) : ""}
                  onChange={(e) => updateField("startDate", e.currentTarget.value)}
                  error={errors.startDate}
                  radius="md" disabled
                />
                <TextInput
                  id="field-endDate"
                  type="date"
                  label="End Date"
                  value={job.endDate ? job.endDate.slice(0, 10) : ""}
                  onChange={(e) => updateField("endDate", e.currentTarget.value)}
                  error={errors.endDate}
                  required
                  radius="md" disabled
                />
              </SimpleGrid>

              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                <NumberInput
                  id="field-salaryMin"
                  label="Salary Min"
                  min={0}
                  value={job.salaryMin ?? ""}
                  onChange={(val) =>
                    updateField("salaryMin", typeof val === "number" ? val : null)
                  }
                  error={errors.salaryMin}
                  disabled={job.salaryType === "Negotiable"}
                  placeholder={
                    job.salaryType === "Negotiable" ? "Disabled (Negotiable)" : "e.g. 50000"
                  }
                  required={job.salaryType !== "Negotiable"}
                  radius="md"
                />
                <NumberInput
                  id="field-salaryMax"
                  label="Salary Max"
                  min={0}
                  value={job.salaryMax ?? ""}
                  onChange={(val) =>
                    updateField("salaryMax", typeof val === "number" ? val : null)
                  }
                  error={errors.salaryMax}
                  disabled={job.salaryType === "Negotiable"}
                  placeholder={
                    job.salaryType === "Negotiable" ? "Disabled (Negotiable)" : "e.g. 80000"
                  }
                  required={job.salaryType !== "Negotiable"}
                  radius="md"
                />
                <Select
                  id="field-currency"
                  label="Currency"
                  placeholder="Select currency"
                  data={["MMK", "YEN"]}
                  value={job.currency || "MMK"}
                  onChange={(val) => {
                    updateField("currency", val || "MMK");
                    // Clear stale salary errors: the minimum depends on the currency
                    setErrors((prev) => ({ ...prev, salaryMin: null, salaryMax: null }));
                  }}
                  disabled={job.salaryType === "Negotiable"}
                  required={job.salaryType !== "Negotiable"}
                  radius="md"
                  allowDeselect={false}
                />
              </SimpleGrid>

              <RichTextarea
                id="field-description"
                label="Job Description"
                minRows={4}
                placeholder="Enter the job description here..."
                value={job.description ?? ""}
                onChange={(val) => updateField("description", val)}
                error={errors.description}
                required
              />

              <RichTextarea
                id="field-requirements"
                label="Job Requirements"
                minRows={4}
                placeholder="Enter the job requirements here..."
                value={requirements}
                onChange={(val) => {
                  setRequirements(val);
                  if (errors.requirements) setErrors({ ...errors, requirements: null });
                }}
                error={errors.requirements}
                required
              />

              <Stack gap="xs" mt="xs">
                <Text size="sm" fw={500} c="#1E293B">Job Images</Text>
                <Text size="xs" c="dimmed">
                  Choose photos from your company gallery to feature on this job post.
                </Text>

                {job.images && job.images.length > 0 && (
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
                  variant="default"
                  leftSection={<IconPhoto size={16} />}
                  onClick={() => setPickerOpened(true)}
                  disabled={job.images && job.images.length >= 6}
                  style={{ alignSelf: "flex-start", borderColor: "#CBD5E1" }}
                  radius="md"
                >
                  {job.images && job.images.length >= 6
                    ? "Maximum 6 photos selected"
                    : "Choose from Company Photos"}
                </Button>
              </Stack>

              <CompanyImagePicker
                opened={pickerOpened}
                onClose={() => setPickerOpened(false)}
                images={companyImages}
                initialSelected={job.images || []}
                onConfirm={(selected) => updateField("images", selected)}
              />
            </Stack>
          </Paper>

          {/* Card 2: Job Details Sections */}
          <Paper withBorder radius="md" p="xl" bg="#FFFFFF" style={{ borderColor: "#E2E8F0" }}>
            <Box mb="md">
              <Text fw={700} size="lg" c="#1E293B">
                Job Details Sections
              </Text>
              <Text size="sm" c="dimmed" mt={2}>
                Add custom sections like Requirements, Benefits, etc.
              </Text>
            </Box>

            <Stack gap="md">
              {job.properties.map((prop, index) => (
                <Paper
                  key={prop.id}
                  withBorder
                  p="md"
                  radius="md"
                  bg="#FFFFFF"
                  style={{ borderColor: "#E2E8F0" }}
                >
                  <Group justify="space-between" align="center" mb="xs">
                    <TextInput
                      placeholder="Section title (e.g. Requirements)"
                      value={prop.jobPropertyKey}
                      onChange={(e) =>
                        updateProperty(index, "jobPropertyKey", e.currentTarget.value)
                      }
                      style={{ flex: 1 }}
                      radius="md"
                    />
                    <ActionIcon
                      className="delete-outline-btn"
                      size="sm"
                      radius="md"
                      onClick={() => removeProperty(index)}
                      title="Remove section"
                    >
                      <IconTrash size={15} />
                    </ActionIcon>
                  </Group>
                  <RichTextarea
                    placeholder="Content (responsibilities, requirements, benefits...)"
                    minRows={3}
                    value={prop.body}
                    onChange={(val) => updateProperty(index, "body", val)}
                  />
                </Paper>
              ))}

              <Menu
                position="bottom"
                middlewares={{ flip: false, shift: true }}
                shadow="md"
                width="target"
              >
                <Menu.Target>
                  <Button
                    variant="outline"
                    color="green"
                    fullWidth
                    style={{
                      borderColor: "#86EFAC",
                      color: "#16A34A",
                      height: 42,
                      backgroundColor: "#FFFFFF",
                    }}
                    leftSection={<IconPlus size={14} />}
                    radius="md"
                    styles={{
                      root: {
                        "&:hover": {
                          backgroundColor: "#16A34A",
                          borderColor: "#16A34A",
                          color: "#FFFFFF",
                        },
                      },
                    }}
                  >
                    Add Section
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  {availableSectionTitles.map((title) => (
                    <Menu.Item key={title} onClick={() => addProperty(title)}>
                      {title}
                    </Menu.Item>
                  ))}
                  {availableSectionTitles.length > 0 && <Menu.Divider />}
                  <Menu.Item onClick={() => addProperty("")} style={{ color: "#64748B" }}>
                    + Custom Section
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </Stack>
          </Paper>

          {/* Card 3: Required Skills */}
          <Paper withBorder radius="md" p="xl" bg="#FFFFFF" style={{ borderColor: "#E2E8F0" }}>
            <Box mb="md">
              <Text fw={700} size="lg" c="#1E293B">
                Required Skills
              </Text>
              <Text size="sm" c="dimmed" mt={2}>
                Define the technical requirements for this role.
              </Text>
            </Box>

            {loadingSkills ? (
              <Loader size="sm" />
            ) : (
              <Stack gap="md">
                {sections.map((section) => {
                  const category = skillCategories.find((c) => c.id === section.skillCategoryId);
                  const categoryKeys = category?.keys ?? [];
                  const usedKeyIds = section.skills.map((sk) => sk.skillKeyId);

                  return (
                    <Paper
                      key={section.tempId}
                      withBorder
                      p="md"
                      radius="md"
                      bg="#FFFFFF"
                      style={{ borderColor: "#E2E8F0" }}
                    >
                      <Group justify="space-between" align="center" mb="sm">
                        <Text fw={700} size="sm" c="#334155">
                          {category?.name ?? "Unknown category"}
                        </Text>
                        <ActionIcon
                          className="delete-outline-btn"
                          size="sm"
                          radius="md"
                          onClick={() => removeCategorySection(section.tempId)}
                          title="Remove category"
                        >
                          <IconTrash size={15} />
                        </ActionIcon>
                      </Group>

                      {section.skills.length > 0 && (
                        <Grid gap="md" mb={6}>
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <Text size="xs" fw={700} c="#475569" style={{ letterSpacing: "0.05em" }}>
                              SKILL NAME
                            </Text>
                          </Grid.Col>
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <Text size="xs" fw={700} c="#475569" style={{ letterSpacing: "0.05em" }}>
                              IMPORTANCE LEVEL
                            </Text>
                          </Grid.Col>
                        </Grid>
                      )}

                      <Stack gap="xs">
                        {section.skills.map((skillRow) => (
                          <Grid gap="md" align="center" key={skillRow.tempId}>
                            <Grid.Col span={{ base: 12, sm: 6 }}>
                              <Select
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
                                searchable
                                radius="md"
                              />
                            </Grid.Col>
                            <Grid.Col span={{ base: 12, sm: 6 }}>
                              <Group gap="xs" wrap="nowrap" align="center">
                                <Select
                                  placeholder="Select importance..."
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
                                  radius="md"
                                  style={{ flex: 1 }}
                                />
                                <ActionIcon
                                  className="delete-outline-btn"
                                  size="sm"
                                  radius="md"
                                  onClick={() => removeSkillRow(section.tempId, skillRow.tempId)}
                                  title="Remove skill"
                                >
                                  <IconTrash size={15} />
                                </ActionIcon>
                              </Group>
                            </Grid.Col>
                          </Grid>
                        ))}
                      </Stack>

                      <Button
                        variant="outline"
                        fullWidth
                        mt="sm"
                        leftSection={<IconPlus size={14} />}
                        onClick={() => addSkillRow(section.tempId)}
                        disabled={
                          categoryKeys.length === 0 ||
                          categoryKeys.every((k) => usedKeyIds.includes(k.id))
                        }
                        style={{
                          borderStyle: "dashed",
                          borderColor: "#CBD5E1",
                          color: "#64748B",
                          backgroundColor: "transparent",
                          height: 38,
                        }}
                        radius="md"
                      >
                        Add Skill
                      </Button>
                    </Paper>
                  );
                })}

                {availableCategories.length > 0 ? (
                  <Menu
                    position="bottom"
                    middlewares={{ flip: false, shift: true }}
                    shadow="md"
                    width="target"
                  >
                    <Menu.Target>
                      <Button
                        variant="outline"
                        color="green"
                        fullWidth
                        style={{
                          borderColor: "#86EFAC",
                          color: "#16A34A",
                          height: 42,
                          backgroundColor: "#FFFFFF",
                        }}
                        leftSection={<IconPlus size={14} />}
                        radius="md"
                        styles={{
                          root: {
                            "&:hover": {
                              backgroundColor: "#16A34A",
                              borderColor: "#16A34A",
                              color: "#FFFFFF",
                            },
                          },
                        }}
                      >
                        Add New Category
                      </Button>
                    </Menu.Target>
                    <Menu.Dropdown>
                      {availableCategories.map((c) => (
                        <Menu.Item key={c.id} onClick={() => addCategorySection(c.id)}>
                          {c.name}
                        </Menu.Item>
                      ))}
                    </Menu.Dropdown>
                  </Menu>
                ) : (
                  sections.length === 0 && (
                    <Text size="sm" c="dimmed">
                      No skill categories available.
                    </Text>
                  )
                )}
              </Stack>
            )}
          </Paper>

          {/* Error returned by the server when saving fails */}
          {submitError && (
            <Text c="red" size="sm" ta="right">
              {submitError}
            </Text>
          )}

          {/* Action buttons at the bottom of the page */}
          <Group justify="flex-end" gap="md" mt="xl" pb="xl">
            <Button
              variant="outline"
              size="md"
              radius="md"
              style={{
                borderColor: "#EF4444",
                color: "#EF4444",
                backgroundColor: "#FFFFFF",
              }}
              styles={{
                root: {
                  "&:hover": {
                    backgroundColor: "#FEF2F2",
                    borderColor: "#DC2626",
                    color: "#DC2626",
                  },
                },
              }}
              onClick={() => {
                try {
                  sessionStorage.removeItem(`admin_job_edit_draft_${id}`);
                  sessionStorage.removeItem("job_preview_data");
                } catch {}
                navigate("/dashboard");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="outline"
              color="green"
              size="md"
              radius="md"
              leftSection={<IconEye size={16} />}
              style={{
                borderColor: "#16A34A",
                color: "#16A34A",
                backgroundColor: "#FFFFFF",
              }}
              styles={{
                root: {
                  "&:hover": {
                    backgroundColor: "#16A34A",
                    borderColor: "#16A34A",
                    color: "#FFFFFF",
                  },
                },
              }}
              onClick={handlePreview}
            >
              Preview
            </Button>
            <Button
              color="green"
              size="md"
              radius="md"
              loading={saving}
              onClick={handleSave}
            >
              Save Changes
            </Button>
          </Group>
        </Stack>
      </Container>

      {/* Floating scroll up / down buttons */}
      <Stack
        gap={8}
        style={{
          position: "fixed",
          bottom: 32,
          right: 32,
          zIndex: 999,
        }}
      >
        <ActionIcon
          size="lg"
          radius="xl"
          variant="default"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          title="Scroll to Top"
          style={{
            backgroundColor: "#FFFFFF",
            borderColor: "#CBD5E1",
            color: "#1E293B",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.12)",
          }}
          styles={{
            root: {
              "&:hover": {
                backgroundColor: "#F8FAFC",
                color: "#16A34A",
                borderColor: "#16A34A",
              },
            },
          }}
        >
          <IconArrowUp size={18} />
        </ActionIcon>
        <ActionIcon
          size="lg"
          radius="xl"
          variant="default"
          onClick={() =>
            window.scrollTo({
              top: document.documentElement.scrollHeight,
              behavior: "smooth",
            })
          }
          title="Scroll to Bottom"
          style={{
            backgroundColor: "#FFFFFF",
            borderColor: "#CBD5E1",
            color: "#1E293B",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.12)",
          }}
          styles={{
            root: {
              "&:hover": {
                backgroundColor: "#F8FAFC",
                color: "#16A34A",
                borderColor: "#16A34A",
              },
            },
          }}
        >
          <IconArrowDown size={18} />
        </ActionIcon>
      </Stack>
    </Box>
  );
}

export default AdminJobDetails;