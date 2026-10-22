import { useEffect, useState, useMemo } from "react";
import {
  Box,
  Card,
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
import { useNavigate, useLocation } from "react-router-dom";
import { IconTrash, IconPlus, IconPhoto, IconEye, IconArrowUp, IconArrowDown, IconArrowLeft } from "@tabler/icons-react";
import { useRequireAdmin, isChiefAdminUser } from "../utils/adminCheck";
import { getMinimumSalary } from "../utils/salaryRules";
import { getJobGroups } from "../services/authService";
import AdminSiteHeader from "../components/AdminSiteHeader";
import CompanyImagePicker from "../components/CompanyImagePicker";
import CountrySelect from "../components/CountrySelect";
import RichTextarea from "../components/RichTextarea";
import defaultSectionTitles from "../data/jobSectionTitles.json";
import type { JobDetail } from "../types/job";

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
  countryCode: string | null;
  type: string;
  jobGroup: string;
  salaryMin: number | undefined;
  salaryMax: number | undefined;
  currency?: string;
  startDate: string;
  endDate: string;
  salaryType: string;
  description: string;
  requirements: string;
}

interface JobFormErrors {
  title?: string | null;
  company?: string | null;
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

interface CompanyOption {
  id: number;
  name: string;
}

function validateJobForm(values: JobFormValues): JobFormErrors {
  const errors: JobFormErrors = {};

  if (!values.title.trim()) errors.title = "Job title is required.";
  if (!values.company.trim()) errors.company = "Company is required.";
  if (!values.location.trim()) errors.location = "Location is required.";
  if (!values.countryCode) errors.countryCode = "Country is required.";
  if (!values.type) errors.type = "Employment type is required.";
  if (!values.jobGroup.trim()) errors.jobGroup = "Job group is required.";
  if (!values.salaryType) errors.salaryType = "Salary type is required.";

  if (values.salaryType !== "Negotiable") {
    if (values.salaryMin === undefined) {
      errors.salaryMin = "Minimum salary is required.";
    }
    if (
      values.salaryMin !== undefined &&
      values.salaryMax !== undefined &&
      values.salaryMin >= values.salaryMax
    ) {
      errors.salaryMax = "Maximum salary must be greater than minimum salary.";
    }

    // Minimum wage check for this currency + salary type. getMinimumSalary
    // returns null when there is no rule (e.g. a currency we don't check yet).
    const currency = values.currency ?? "MMK";
    const minimum = getMinimumSalary(currency, values.salaryType);
    if (minimum !== null) {
      const message = `Minimum ${values.salaryType.toLowerCase()} salary for ${currency} is ${minimum.toLocaleString("en-US")}.`;
      if (values.salaryMin !== undefined && values.salaryMin < minimum) {
        errors.salaryMin = message;
      }

    }
  }

  const cleanDesc = values.description.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  if (!cleanDesc) errors.description = "Description is required.";

  const cleanReq = values.requirements.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
  if (!cleanReq) errors.requirements = "Job requirements are required.";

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

function scrollToFirstError(clientErrors: JobFormErrors) {
  const FIELD_ORDER: (keyof JobFormErrors)[] = [
    "title",
    "company",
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
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [type, setType] = useState("");
  const [jobGroup, setJobGroup] = useState("");
  const [allJobs, setAllJobs] = useState<{ company: string | null; jobGroup: string | null }[]>([]);
  const [salaryMin, setSalaryMin] = useState<number | undefined>();
  const [salaryMax, setSalaryMax] = useState<number | undefined>();
  const [currency, setCurrency] = useState("MMK");
  const [salaryType, setSalaryType] = useState("");
  const [description, setDescription] = useState("");
  const [requirements, setRequirements] = useState("");
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState("");
  const [properties, setProperties] = useState<PropertySection[]>([]);

  // Grouped skill sections: one entry per category, each holding its own skill rows
  const [sections, setSections] = useState<CategorySection[]>([]);

  const [skillCategories, setSkillCategories] = useState<SkillCategoryWithKeys[]>([]);
  const [loadingSkills, setLoadingSkills] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<JobFormErrors>({});
  // Error message returned by the server when publishing fails
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState<string>("");
  const [companyImages, setCompanyImages] = useState<string[]>([]);
  const [companyLocations, setCompanyLocations] = useState<any[]>([]);
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [pickerOpened, setPickerOpened] = useState(false);
  const [dbJobGroups, setDbJobGroups] = useState<string[]>([]);

  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [companyPhone, setCompanyPhone] = useState<string | null>(null);
  const [companyURL, setCompanyURL] = useState<string | null>(null);

  const locationState = useLocation();

  useEffect(() => {
    if (!currentAdmin?.companyId) return;
    fetch(`http://localhost:5000/api/companies/${currentAdmin.companyId}`)
      .then((res) => res.json())
      .then((data: any) => {
        setCompanyName(data.name || "");
        setCompanyLogo(data.logo || null);
        setCompanyPhone(data.phoneNumber || data.companyPhone || null);
        setCompanyURL(data.companyURL || null);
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
    const targetCompanyId = currentAdmin?.companyId;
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
  }, [currentAdmin?.companyId]);

  const [companies, setCompanies] = useState<CompanyOption[]>([]);

  useEffect(() => {
    fetch("http://localhost:5000/api/companies")
      .then((res) => res.json())
      .then((data: CompanyOption[]) => setCompanies(data))
      .catch((err) => console.log(err));
  }, []);

  const addProperty = (sectionTitle: string = "") => {
    setProperties((prev) => [
      ...prev,
      { tempId: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, jobPropertyKey: sectionTitle, body: "" },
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

  // Categories not yet added as a section, available in the "+ Add Category" dropdown
  const availableCategories = useMemo(() => {
    const usedIds = sections.map((s) => s.skillCategoryId);
    return skillCategories.filter((c) => !usedIds.includes(c.id));
  }, [skillCategories, sections]);

  // Section titles from JSON not yet added
  const availableSectionTitles = useMemo(() => {
    const existing = properties.map((p) => p.jobPropertyKey.trim().toLowerCase());
    return (defaultSectionTitles as string[]).filter((t) => !existing.includes(t.toLowerCase()));
  }, [properties]);

  const companyJobGroups = useMemo(() => {
    const set = new Set<string>();
    dbJobGroups.forEach((g) => set.add(g));
    const all = Array.from(set).sort((a, b) => a.localeCompare(b));
    if (!isChief && currentAdmin?.assignedJobGroups && currentAdmin.assignedJobGroups.length > 0) {
      return all.filter((g) => currentAdmin.assignedJobGroups!.includes(g));
    }
    return all;
  }, [dbJobGroups, currentAdmin, isChief]);

  // Rehydrate draft if returning from preview
  useEffect(() => {
    try {
      const draft =
        (locationState.state as any)?.draft ||
        JSON.parse(sessionStorage.getItem("admin_job_create_draft") || "null");

      if (draft) {
        if (draft.title !== undefined) setTitle(draft.title);
        if (draft.location !== undefined) setLocation(draft.location);
        if (draft.countryCode !== undefined) setCountryCode(draft.countryCode);
        if (draft.type !== undefined) setType(draft.type);
        if (draft.jobGroup !== undefined) setJobGroup(draft.jobGroup);
        if (draft.salaryMin !== undefined) setSalaryMin(draft.salaryMin);
        if (draft.salaryMax !== undefined) setSalaryMax(draft.salaryMax);
        if (draft.currency !== undefined) setCurrency(draft.currency);
        if (draft.salaryType !== undefined) setSalaryType(draft.salaryType);
        if (draft.startDate !== undefined) setStartDate(draft.startDate);
        if (draft.endDate !== undefined) setEndDate(draft.endDate);
        if (draft.description !== undefined) setDescription(draft.description);
        if (draft.requirements !== undefined) setRequirements(draft.requirements);
        if (draft.selectedImages !== undefined) setSelectedImages(draft.selectedImages);
        if (draft.properties !== undefined) setProperties(draft.properties);
        if (draft.sections !== undefined) setSections(draft.sections);
      }
    } catch {}
  }, []);

  const handlePreview = () => {
    const clientErrors = validateJobForm({
      title,
      company: companyName,
      location,
      countryCode,
      type,
      jobGroup,
      salaryMin,
      salaryMax,
      currency,
      salaryType,
      description,
      requirements,
      startDate,
      endDate,
    });

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      scrollToFirstError(clientErrors);
      return;
    }

    setErrors({});

    const flattenedSkills = sections.flatMap((section) =>
      section.skills
        .filter((sk) => sk.skillKeyId !== null && sk.importanceLevel)
        .map((sk) => ({
          skillCategoryId: section.skillCategoryId,
          skillKeyId: sk.skillKeyId,
          importanceLevel: sk.importanceLevel,
        }))
    );

    const draftPayload = {
      title,
      company: companyName,
      location,
      countryCode,
      type,
      jobGroup,
      startDate,
      endDate,
      salaryMin: salaryType === "Negotiable" ? null : (salaryMin ?? null),
      salaryMax: salaryType === "Negotiable" ? null : (salaryMax ?? null),
      currency,
      salaryType,
      description,
      requirements,
      images: selectedImages,
      properties: properties.map((p) => ({
        jobPropertyKey: p.jobPropertyKey,
        body: p.body,
      })),
      skills: flattenedSkills,
    };

    const skillsByCategory = sections
      .map((sec) => {
        const cat = skillCategories.find((c) => c.id === sec.skillCategoryId);
        const catName = cat?.name || "Required Skills";
        const required: string[] = [];
        const preferred: string[] = [];
        sec.skills.forEach((sk) => {
          if (!sk.skillKeyId) return;
          const key = cat?.keys.find((k) => k.id === sk.skillKeyId);
          if (!key) return;
          if (sk.importanceLevel?.toLowerCase() === "preferred") {
            preferred.push(key.name);
          } else {
            required.push(key.name);
          }
        });
        return { category: catName, required, preferred };
      })
      .filter((item) => item.required.length > 0 || item.preferred.length > 0);

    const previewJob: JobDetail = {
      id: -1,
      title,
      description,
      requirements,
      company: companyName,
      logo: companyLogo || null,
      companyPhone: companyPhone || null,
      companyURL: companyURL || null,
      location,
      countryCode,
      jobGroup,
      salaryMin: salaryType === "Negotiable" ? null : (salaryMin ?? null),
      salaryMax: salaryType === "Negotiable" ? null : (salaryMax ?? null),
      salaryType,
      type,
      startDate,
      endDate,
      images: selectedImages,
      properties: properties.map((p, idx) => ({
        id: idx + 1,
        jobPostId: -1,
        jobPropertyKey: p.jobPropertyKey,
        body: p.body,
      })),
      skillsByCategory,
      skillCategories: skillCategories.map((c) => c.name),
      createdAt: new Date().toISOString(),
    };

    try {
      sessionStorage.setItem("job_preview_data", JSON.stringify(previewJob));
      sessionStorage.setItem(
        "admin_job_create_draft",
        JSON.stringify({
          title,
          company: companyName,
          location,
          countryCode,
          type,
          jobGroup,
          salaryMin,
          salaryMax,
          currency,
          salaryType,
          startDate,
          endDate,
          description,
          requirements,
          selectedImages,
          properties,
          sections,
        })
      );
    } catch {}

    navigate("/jobs/preview", {
      state: {
        previewJob,
        returnUrl: "/admin/jobs/new",
        isEdit: false,
        draftPayload,
      },
    });
  };

  const handleSave = async () => {
    const clientErrors = validateJobForm({
      title,
      company: companyName,
      location,
      countryCode,
      type,
      jobGroup,
      salaryMin,
      salaryMax,
      currency,
      salaryType,
      description,
      requirements,
      startDate,
      endDate,
    });

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      scrollToFirstError(clientErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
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
        countryCode,
        type,
        jobGroup,
        startDate,
        endDate,
        salaryMin: salaryType === "Negotiable" ? null : (salaryMin ?? null),
        salaryMax: salaryType === "Negotiable" ? null : (salaryMax ?? null),
        currency,
        salaryType,
        description,
        requirements,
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

      if (!res.ok) {
        // Show the server's own message (e.g. the minimum salary error)
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? body?.error ?? "Create failed");
      }
      const created = await res.json();
      try {
        sessionStorage.removeItem("admin_job_create_draft");
        sessionStorage.removeItem("job_preview_data");
      } catch {}
      navigate("/dashboard", { state: { highlightId: created.id, successType: "create", jobTitle: title } });
    } catch (err) {
      console.log(err);
      setSubmitError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setTitle("");
    setCompany("");
    setLocation("");
    setCountryCode(null);
    setType("");
    setJobGroup("");
    setSalaryMin(undefined);
    setSalaryMax(undefined);
    setSalaryType("");
    setDescription("");
    setRequirements("");
    setStartDate(todayStr);
    setEndDate("");
    setProperties([]);
    setSections([]);
    setSelectedImages([]);
    setErrors({});
    setSubmitError(null);
    try {
      sessionStorage.removeItem("admin_job_create_draft");
      sessionStorage.removeItem("job_preview_data");
    } catch {}
    navigate("/dashboard");
  };

  return (
    <Box style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
      {/* Navigation matching Admin Dashboard */}
      <AdminSiteHeader />

      <Container size="md" py={28} style={{ maxWidth: 840 }}>
        <Group justify="space-between" align="center" mb={20} wrap="wrap">
          <Title order={3} fw={700} c="#1E293B" style={{ fontSize: "1.25rem" }}>
            Post New Job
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
                value={title}
                onChange={(e) => {
                  setTitle(e.currentTarget.value);
                  if (errors.title) setErrors({ ...errors, title: null });
                }}
                error={errors.title}
                required
                radius="md"
              />

              <TextInput
                id="field-company"
                label="Company"
                value={companyName || "Loading..."}
                disabled
                radius="md"
                styles={{ input: { backgroundColor: "#F8FAFC", color: "#64748B" } }}
              />

              <Select
                id="field-location"
                label="Location"
                placeholder="Select a branch location"
                data={companyLocations.map((loc, index) => {
                  const bTitle = loc.title || `Branch ${index + 1}`;
                  const address = loc.displayAddress || loc.address || "No address specified";
                  return {
                    value: `${bTitle}, ${address}`,
                    label: `${bTitle} - ${address}`,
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
                radius="md"
              />

              <CountrySelect
                id="field-countryCode"
                value={countryCode}
                onChange={(code) => {
                  setCountryCode(code);
                  if (errors.countryCode) setErrors({ ...errors, countryCode: null });
                }}
                error={errors.countryCode}
                required
              />
              
              <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                <Select
                  id="field-type"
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
                  radius="md"
                />

                <Select
                  id="field-jobGroup"
                  label="Job Group"
                  placeholder={companyJobGroups.length ? "Select group" : "No job groups available"}
                  data={companyJobGroups}
                  value={jobGroup || null}
                  onChange={(val) => {
                    setJobGroup(val ?? "");
                    if (errors.jobGroup) setErrors({ ...errors, jobGroup: null });
                  }}
                  searchable
                  disabled={companyJobGroups.length === 0}
                  error={errors.jobGroup}
                  required
                  radius="md"
                />
              </SimpleGrid>

              <Select
                id="field-salaryType"
                label="Salary Type"
                placeholder="Select salary type"
                data={["Hourly", "Monthly", "Yearly", "Negotiable"]}
                value={salaryType || null}
                onChange={(val) => {
                  const newType = val ?? "";
                  setSalaryType(newType);
                  if (newType === "Negotiable") {
                    setSalaryMin(undefined);
                    setSalaryMax(undefined);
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
                  radius="md"
                />
                <TextInput
                  id="field-endDate"
                  type="date"
                  label="End Date"
                  value={endDate}
                  min={startDate || todayStr}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    setEndDate(val);
                    if (errors.endDate) setErrors({ ...errors, endDate: null });
                  }}
                  error={errors.endDate}
                  required
                  radius="md"
                />
              </SimpleGrid>

              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                <NumberInput
                  id="field-salaryMin"
                  label="Salary Min"
                  value={salaryMin}
                  onChange={(val) => {
                    setSalaryMin(typeof val === "number" ? val : undefined);
                    if (errors.salaryMin || errors.salaryMax) {
                      setErrors((prev) => ({ ...prev, salaryMin: null, salaryMax: null }));
                    }
                  }}
                  error={errors.salaryMin}
                  disabled={salaryType === "Negotiable"}
                  placeholder={salaryType === "Negotiable" ? "Disabled (Negotiable)" : "e.g. 50000"}
                  required={salaryType !== "Negotiable"}
                  radius="md"
                />
                <NumberInput
                  id="field-salaryMax"
                  label="Salary Max"
                  value={salaryMax}
                  onChange={(val) => {
                    setSalaryMax(typeof val === "number" ? val : undefined);
                    if (errors.salaryMax) setErrors({ ...errors, salaryMax: null });
                  }}
                  error={errors.salaryMax}
                  disabled={salaryType === "Negotiable"}
                  placeholder={salaryType === "Negotiable" ? "Disabled (Negotiable)" : "e.g. 80000"}
                  required={salaryType !== "Negotiable"}
                  radius="md"
                />
                <Select
                  id="field-currency"
                  label="Currency"
                  placeholder="Select currency"
                  data={["MMK", "YEN"]}
                  value={currency}
                  onChange={(val) => {
                    setCurrency(val || "MMK");
                    // Clear stale salary errors: the minimum depends on the currency
                    setErrors((prev) => ({ ...prev, salaryMin: null, salaryMax: null }));
                  }}
                  disabled={salaryType === "Negotiable"}
                  required={salaryType !== "Negotiable"}
                  radius="md"
                  allowDeselect={false}
                />
              </SimpleGrid>

              <RichTextarea
                id="field-description"
                label="Job Description"
                minRows={4}
                placeholder="Enter the job description here..."
                value={description}
                onChange={(val) => {
                  setDescription(val);
                  if (errors.description) setErrors({ ...errors, description: null });
                }}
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
                  variant="default"
                  leftSection={<IconPhoto size={16} />}
                  onClick={() => setPickerOpened(true)}
                  disabled={selectedImages.length >= 6}
                  style={{ alignSelf: "flex-start", borderColor: "#CBD5E1" }}
                  radius="md"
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
              {properties.map((prop) => (
                <Paper
                  key={prop.tempId}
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
                        updateProperty(prop.tempId, "jobPropertyKey", e.currentTarget.value)
                      }
                      style={{ flex: 1 }}
                      radius="md"
                    />
                    <ActionIcon
                      className="delete-outline-btn"
                      size="sm"
                      radius="md"
                      onClick={() => removeProperty(prop.tempId)}
                      title="Remove section"
                    >
                      <IconTrash size={15} />
                    </ActionIcon>
                  </Group>
                  <RichTextarea
                    placeholder="Content (responsibilities, requirements, benefits...)"
                    minRows={3}
                    value={prop.body}
                    onChange={(val) => updateProperty(prop.tempId, "body", val)}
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

          {/* Error returned by the server when publishing fails */}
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
              onClick={handleCancel}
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
              Publish Job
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

export default AdminJobCreate;