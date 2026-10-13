import { useEffect, useMemo, useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  CloseButton,
  Group,
  Modal,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconInfoCircle,
  IconPencil,
  IconSearch,
  IconTrash,
} from "@tabler/icons-react";
import {
  createCategory,
  createSkill,
  deleteCategory,
  deleteSkill,
  fetchSkills,
  type SkillCategoryItem,
  type SkillItem,
  updateCategory,
  updateSkill,
} from "../services/skillService";
import { useRequireAdmin } from "../utils/adminCheck";

const ITEMS_PER_PAGE = 5;

function toTitleCase(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return "";
      if (word === "&" || word === "/") return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

interface SkillCategoryManagerProps {
  companyId?: number;
}

export default function SkillCategoryManager({ companyId: propCompanyId }: SkillCategoryManagerProps = {}) {
  const currentAdmin = useRequireAdmin();
  const activeCompanyId = propCompanyId || currentAdmin?.companyId || 1;

  const [categories, setCategories] = useState<SkillCategoryItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  // Single Input for Category (used for both typing/adding and instant live filtering)
  const [newCategoryInput, setNewCategoryInput] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Single Input for Skill (used for both typing/adding and instant live filtering)
  const [newSkillInput, setNewSkillInput] = useState("");
  const [skillError, setSkillError] = useState<string | null>(null);

  // Inline Editing State
  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [editCategoryName, setEditCategoryName] = useState("");
  const [editingSkillId, setEditingSkillId] = useState<number | null>(null);
  const [editSkillName, setEditSkillName] = useState("");

  // Pagination State
  const [catPage, setCatPage] = useState(1);
  const [skillPage, setSkillPage] = useState(1);

  // Delete Modal State (Orange Warning)
  const [deleteCatModalOpen, setDeleteCatModalOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<SkillCategoryItem | null>(null);
  const [deleteCatError, setDeleteCatError] = useState<string | null>(null);
  const [isDeletingCat, setIsDeletingCat] = useState(false);

  const [deleteSkillModalOpen, setDeleteSkillModalOpen] = useState(false);
  const [skillToDelete, setSkillToDelete] = useState<SkillItem | null>(null);
  const [deleteSkillError, setDeleteSkillError] = useState<string | null>(null);
  const [isDeletingSkill, setIsDeletingSkill] = useState(false);

  // Highlight newly added items
  const [highlightedCategoryId, setHighlightedCategoryId] = useState<number | null>(null);
  const [highlightedSkillId, setHighlightedSkillId] = useState<number | null>(null);

  const loadData = async (keepSelection = true): Promise<SkillCategoryItem[]> => {
    try {
      setLoading(true);
      const data = await fetchSkills(activeCompanyId);
      setCategories(data);
      if (data.length > 0) {
        if (!keepSelection || !selectedCategoryId || !data.some((c) => c.id === selectedCategoryId)) {
          setSelectedCategoryId(data[0].id);
        }
      } else {
        setSelectedCategoryId(null);
      }
      return data;
    } catch (err) {
      console.error("Failed to load skills and categories:", err);
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, [activeCompanyId]);

  const selectedCategory = useMemo(() => {
    return categories.find((c) => c.id === selectedCategoryId) || null;
  }, [categories, selectedCategoryId]);

  // Filtered Categories based on single input (sorted A-Z)
  const filteredCategories = useMemo(() => {
    const list = !newCategoryInput.trim()
      ? categories
      : categories.filter((c) => c.name.toLowerCase().includes(newCategoryInput.trim().toLowerCase()));
    return [...list].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }, [categories, newCategoryInput]);

  const catTotalPages = Math.ceil(filteredCategories.length / ITEMS_PER_PAGE) || 1;
  const paginatedCategories = useMemo(() => {
    const start = (catPage - 1) * ITEMS_PER_PAGE;
    return filteredCategories.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredCategories, catPage]);

  // Skills of selected category
  const skillsForSelectedCategory = useMemo(() => {
    return selectedCategory ? selectedCategory.keys : [];
  }, [selectedCategory]);

  // Filtered Skills based on single input (sorted A-Z)
  const filteredSkills = useMemo(() => {
    const list = !newSkillInput.trim()
      ? skillsForSelectedCategory
      : skillsForSelectedCategory.filter((s) => s.name.toLowerCase().includes(newSkillInput.trim().toLowerCase()));
    return [...list].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }, [skillsForSelectedCategory, newSkillInput]);

  const skillTotalPages = Math.ceil(filteredSkills.length / ITEMS_PER_PAGE) || 1;
  const paginatedSkills = useMemo(() => {
    const start = (skillPage - 1) * ITEMS_PER_PAGE;
    return filteredSkills.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredSkills, skillPage]);

  // Handle Add Category
  const handleAddCategory = async () => {
    setCategoryError(null);
    const trimmed = newCategoryInput.trim();
    if (!trimmed) {
      setCategoryError("Please enter a category name.");
      return;
    }
    const titleCased = toTitleCase(trimmed);
    const exists = categories.some(
      (c) => c.name.trim().toLowerCase() === titleCased.toLowerCase()
    );
    if (exists) {
      setCategoryError("Category name already exists.");
      return;
    }

    try {
      const created = await createCategory(activeCompanyId, titleCased);
      setNewCategoryInput("");
      const freshData = await loadData(true);
      setSelectedCategoryId(created.id);

      // Navigate to the page where the new category appears (sorted A-Z)
      const sorted = [...freshData].sort((a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase())
      );
      const idx = sorted.findIndex((c) => c.id === created.id);
      if (idx >= 0) setCatPage(Math.floor(idx / ITEMS_PER_PAGE) + 1);

      // Highlight it
      setHighlightedCategoryId(created.id);
      setTimeout(() => setHighlightedCategoryId(null), 2500);
    } catch (err: any) {
      setCategoryError(err.message || "Failed to add category.");
    }
  };

  // Handle Inline Edit Category
  const startEditCategory = (cat: SkillCategoryItem) => {
    setEditingCategoryId(cat.id);
    setEditCategoryName(cat.name);
    setCategoryError(null);
  };

  const cancelEditCategory = () => {
    setEditingCategoryId(null);
    setEditCategoryName("");
    setCategoryError(null);
  };

  const handleSaveEditCategory = async () => {
    if (editingCategoryId === null) return;
    const trimmed = editCategoryName.trim();
    if (!trimmed) {
      setCategoryError("Category name cannot be empty.");
      return;
    }
    const titleCased = toTitleCase(trimmed);
    const exists = categories.some(
      (c) => c.id !== editingCategoryId && c.name.trim().toLowerCase() === titleCased.toLowerCase()
    );
    if (exists) {
      setCategoryError("Category name already exists.");
      return;
    }

    try {
      await updateCategory(editingCategoryId, titleCased);
      setEditingCategoryId(null);
      setEditCategoryName("");
      await loadData(true);
    } catch (err: any) {
      setCategoryError(err.message || "Failed to update category.");
    }
  };

  // Handle Delete Category
  const confirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    setIsDeletingCat(true);
    setDeleteCatError(null);
    try {
      await deleteCategory(categoryToDelete.id);
      setDeleteCatModalOpen(false);
      setCategoryToDelete(null);
      await loadData(false);
      setCatPage(1);
    } catch (err: any) {
      console.error("Failed to delete category:", err);
      setDeleteCatError(err.message || "Failed to delete category.");
    } finally {
      setIsDeletingCat(false);
    }
  };

  // Handle Add Skill
  const handleAddSkill = async () => {
    setSkillError(null);
    if (!selectedCategory) {
      setSkillError("Please select a category first.");
      return;
    }
    const trimmed = newSkillInput.trim();
    if (!trimmed) {
      setSkillError("Please enter a skill name.");
      return;
    }
    const lowerCased = trimmed.toLowerCase();
    const exists = skillsForSelectedCategory.some(
      (s) => s.name.trim().toLowerCase() === lowerCased
    );
    if (exists) {
      setSkillError("Skill name already exists in this category.");
      return;
    }

    try {
      const created = await createSkill(selectedCategory.id, lowerCased);
      setNewSkillInput("");
      const freshData = await loadData(true);

      // Navigate to the page where the new skill appears (sorted A-Z)
      const freshCat = freshData.find((c) => c.id === selectedCategory.id);
      if (freshCat) {
        const sortedSkills = [...freshCat.keys].sort((a, b) =>
          a.name.toLowerCase().localeCompare(b.name.toLowerCase())
        );
        const idx = sortedSkills.findIndex((s) => s.id === created.id);
        if (idx >= 0) setSkillPage(Math.floor(idx / ITEMS_PER_PAGE) + 1);
      }

      // Highlight it
      setHighlightedSkillId(created.id);
      setTimeout(() => setHighlightedSkillId(null), 2500);
    } catch (err: any) {
      setSkillError(err.message || "Failed to add skill.");
    }
  };

  // Handle Inline Edit Skill
  const startEditSkill = (skill: SkillItem) => {
    setEditingSkillId(skill.id);
    setEditSkillName(skill.name);
    setSkillError(null);
  };

  const cancelEditSkill = () => {
    setEditingSkillId(null);
    setEditSkillName("");
    setSkillError(null);
  };

  const handleSaveEditSkill = async () => {
    if (editingSkillId === null) return;
    const trimmed = editSkillName.trim();
    if (!trimmed) {
      setSkillError("Skill name cannot be empty.");
      return;
    }
    const lowerCased = trimmed.toLowerCase();
    const exists = skillsForSelectedCategory.some(
      (s) => s.id !== editingSkillId && s.name.trim().toLowerCase() === lowerCased
    );
    if (exists) {
      setSkillError("Skill name already exists in this category.");
      return;
    }

    try {
      await updateSkill(editingSkillId, lowerCased);
      setEditingSkillId(null);
      setEditSkillName("");
      await loadData(true);
    } catch (err: any) {
      setSkillError(err.message || "Failed to update skill.");
    }
  };

  // Handle Delete Skill
  const confirmDeleteSkill = async () => {
    if (!skillToDelete) return;
    setIsDeletingSkill(true);
    setDeleteSkillError(null);
    try {
      await deleteSkill(skillToDelete.id);
      setDeleteSkillModalOpen(false);
      setSkillToDelete(null);
      await loadData(true);
      if (paginatedSkills.length === 1 && skillPage > 1) {
        setSkillPage((p) => p - 1);
      }
    } catch (err: any) {
      console.error("Failed to delete skill:", err);
      setDeleteSkillError(err.message || "Failed to delete skill.");
    } finally {
      setIsDeletingSkill(false);
    }
  };

  const catStart = filteredCategories.length === 0 ? 0 : (catPage - 1) * ITEMS_PER_PAGE + 1;
  const catEnd = Math.min(catPage * ITEMS_PER_PAGE, filteredCategories.length);

  const skillStart = filteredSkills.length === 0 ? 0 : (skillPage - 1) * ITEMS_PER_PAGE + 1;
  const skillEnd = Math.min(skillPage * ITEMS_PER_PAGE, filteredSkills.length);

  return (
    <Box mt={20}>
      <style>{`
        @keyframes highlightPulse {
          0%   { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.55); background-color: #DCFCE7; border-color: #16A34A; }
          50%  { box-shadow: 0 0 0 6px rgba(22, 163, 74, 0.12); background-color: #F0FDF4; border-color: #16A34A; }
          100% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0); background-color: #FFFFFF; border-color: #E2E8F0; }
        }
        .skill-highlight-new {
          animation: highlightPulse 2.5s ease forwards;
        }
        @keyframes newBadgePop {
          0%   { transform: scale(0.6); opacity: 0; }
          60%  { transform: scale(1.15); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
      {/* ── Top Info Banner (Orange) ────────────────── */}
      <Paper
        p="md"
        radius="md"
        mb={24}
        style={{
          backgroundColor: "#FFF7ED",
          border: "1px solid #FDBA74",
        }}
      >
        <Group align="flex-start" gap={12} wrap="nowrap">
          <IconInfoCircle size={22} color="#EA580C" style={{ flexShrink: 0, marginTop: 2 }} />
          <Text size="sm" c="#9A3412" lh={1.5}>
            Select any <Text component="span" fw={700} c="#C2410C">Category</Text> on the left to filter and manage its corresponding <Text component="span" fw={700} c="#C2410C">Skills</Text> on the right. Add new entries directly using the inline inputs without opening modals.
          </Text>
        </Group>
      </Paper>

      {/* ── Two Columns (Categories & Skills) ───────── */}
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        {/* ── LEFT CARD: Categories ───────────────────── */}
        <Paper withBorder radius="md" p="lg" bg="#FFFFFF" style={{ borderColor: "#E2E8F0" }}>
          <Text fw={700} size="lg" c="#1E293B">
            Categories
          </Text>
          <Text size="sm" c="#64748B" mt={2} mb={16}>
            Total : {categories.length}
          </Text>

          {/* Add Category row (Single Input with X clear button) */}
          <Group gap={8} mb={12} align="center" wrap="nowrap">
            <TextInput
              placeholder="Enter category name..."
              value={newCategoryInput}
              onChange={(e) => {
                setNewCategoryInput(e.target.value);
                setCatPage(1);
                if (categoryError) setCategoryError(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
              rightSection={
                newCategoryInput ? (
                  <CloseButton
                    size="sm"
                    onClick={() => {
                      setNewCategoryInput("");
                      setCatPage(1);
                      if (categoryError) setCategoryError(null);
                    }}
                    aria-label="Clear category input"
                  />
                ) : null
              }
              radius="md"
              style={{ flex: 1 }}
              styles={{
                input: {
                  borderColor: "#CBD5E1",
                  fontSize: "0.875rem",
                },
              }}
            />
            <ActionIcon
              variant="default"
              color="gray"
              size={36}
              radius="md"
              style={{ borderColor: "#CBD5E1", flexShrink: 0 }}
              onClick={() => {
                setCatPage(1);
              }}
              title="Search categories"
            >
              <IconSearch size={16} color="#64748B" />
            </ActionIcon>
            <Button
              variant="default"
              className="btn-filter-default"
              radius="md"
              size="sm"
              style={{
                flexShrink: 0,
                fontWeight: 600,
              }}
              onClick={handleAddCategory}
            >
              + Add
            </Button>
          </Group>

          {categoryError && (
            <Alert color="red" radius="md" p="xs" mb={12} variant="light">
              <Text size="xs">{categoryError}</Text>
            </Alert>
          )}

          {/* Category List */}
          <Stack gap={8} mb={16} style={{ minHeight: 180 }}>
            {paginatedCategories.length > 0 ? (
              paginatedCategories.map((cat) => {
                const isSelected = selectedCategoryId === cat.id;
                const isEditing = editingCategoryId === cat.id;

                if (isEditing) {
                  return (
                    <Box
                      key={cat.id}
                      p="xs"
                      style={{
                        borderRadius: 8,
                        border: "1.5px solid #16A34A",
                        backgroundColor: "#F8FAFC",
                      }}
                    >
                      <Group gap={8} align="center" wrap="nowrap">
                        <TextInput
                          value={editCategoryName}
                          onChange={(e) => setEditCategoryName(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSaveEditCategory()}
                          size="sm"
                          radius="md"
                          style={{ flex: 1 }}
                          autoFocus
                          styles={{
                            input: {
                              borderColor: "#16A34A",
                              fontSize: "0.875rem",
                            },
                          }}
                        />
                        <Button
                          className="btn-modal-confirm"
                          size="xs"
                          radius="md"
                          style={{ backgroundColor: "#16A34A", color: "#FFFFFF", fontWeight: 600 }}
                          onClick={handleSaveEditCategory}
                        >
                          Save
                        </Button>
                        <Button
                          className="btn-modal-cancel"
                          size="xs"
                          radius="md"
                          variant="default"
                          style={{ color: "#475569", fontWeight: 600 }}
                          onClick={cancelEditCategory}
                        >
                          Cancel
                        </Button>
                      </Group>
                    </Box>
                  );
                }

                return (
                  <Box
                    key={cat.id}
                    onClick={() => {
                      setSelectedCategoryId(cat.id);
                      setSkillPage(1);
                      setNewSkillInput("");
                    }}
                    className={highlightedCategoryId === cat.id ? "skill-highlight-new" : undefined}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 8,
                      border: isSelected ? "1.5px solid #16A34A" : "1px solid #E2E8F0",
                      backgroundColor: isSelected ? "rgba(22, 163, 74, 0.08)" : "#FFFFFF",
                      cursor: "pointer",
                      transition: highlightedCategoryId === cat.id ? "none" : "all 0.15s ease",
                    }}
                  >
                    <Group justify="space-between" align="center" wrap="nowrap">
                      <Group gap={6} align="center" style={{ overflow: "hidden", flex: 1 }}>
                        <Text
                          fw={isSelected ? 700 : 500}
                          size="sm"
                          c={isSelected ? "#15803D" : "#1E293B"}
                          style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        >
                          {toTitleCase(cat.name)}
                        </Text>
                        {highlightedCategoryId === cat.id && (
                          <Badge
                            size="xs"
                            radius="sm"
                            style={{
                              backgroundColor: "#16A34A",
                              color: "#FFFFFF",
                              fontWeight: 700,
                              letterSpacing: "0.05em",
                              flexShrink: 0,
                              animation: "newBadgePop 0.3s ease",
                            }}
                          >
                            NEW
                          </Badge>
                        )}
                      </Group>

                      <Group gap={6} wrap="nowrap">
                        <ActionIcon
                          className="btn-modal-cancel"
                          size={32}
                          radius="md"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditCategory(cat);
                          }}
                          title="Edit Category"
                          aria-label="Edit Category"
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <Tooltip
                          label={cat.inUse ? "Cannot delete: connected to existing job post(s)" : "Delete Category"}
                          withArrow
                          position="top"
                        >
                          <Box component="span" style={{ display: "inline-flex" }}>
                            <ActionIcon
                              className="btn-modal-cancel"
                              size={32}
                              radius="md"
                              disabled={cat.inUse}
                              style={cat.inUse ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCategoryToDelete(cat);
                                setDeleteCatError(null);
                                setDeleteCatModalOpen(true);
                              }}
                              title="Delete Category"
                              aria-label="Delete Category"
                            >
                              <IconTrash size={16} />
                            </ActionIcon>
                          </Box>
                        </Tooltip>
                      </Group>
                    </Group>
                  </Box>
                );
              })
            ) : (
            <Box
              style={{
                width: "100%",
                minHeight: 180,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                color: "#94A3B8",
              }}
            >
              <Text size="sm">No categories found.</Text>
            </Box>
            )}
          </Stack>

          {/* Categories Pagination */}
          <Group justify="space-between" align="center" pt={8} style={{ borderTop: "1px solid #F1F5F9" }}>
            <Text size="xs" c="#64748B">
              Showing {catStart}–{catEnd} of {filteredCategories.length}
            </Text>
            <Group gap={6} align="center">
              <Button
                variant="subtle"
                size="compact-xs"
                color="gray"
                disabled={catPage <= 1}
                onClick={() => setCatPage((p) => Math.max(1, p - 1))}
                style={{ fontWeight: 500 }}
              >
                Prev
              </Button>
              <Badge
                variant="outline"
                color="gray"
                radius="sm"
                size="sm"
                styles={{
                  root: {
                    borderColor: "#CBD5E1",
                    color: "#1E293B",
                    fontWeight: 600,
                    textTransform: "none",
                  },
                }}
              >
                {catPage} / {catTotalPages}
              </Badge>
              <Button
                variant="subtle"
                size="compact-xs"
                color="gray"
                disabled={catPage >= catTotalPages}
                onClick={() => setCatPage((p) => Math.min(catTotalPages, p + 1))}
                style={{ fontWeight: 500 }}
              >
                Next
              </Button>
            </Group>
          </Group>
        </Paper>

        {/* ── RIGHT CARD: Skills ──────────────────────── */}
        {/* flex column so the list area can grow to the card's (stretched) height */}
        <Paper
          withBorder
          radius="md"
          p="lg"
          bg="#FFFFFF"
          style={{ borderColor: "#E2E8F0", display: "flex", flexDirection: "column" }}
        >
          <Text fw={700} size="lg" c="#1E293B">
            Skills
          </Text>
          <Group gap={6} mt={2} mb={16} align="center">
            <Text size="sm" c="#64748B">
              Total : {skillsForSelectedCategory.length}
            </Text>
            <Text size="sm" c="#CBD5E1">
              |
            </Text>
            <Text size="sm" c="#64748B">
              Category :{" "}
              <Text component="span" fw={700} c="#1E293B">
                {selectedCategory ? toTitleCase(selectedCategory.name) : "None selected"}
              </Text>
            </Text>
          </Group>

          {/* Add Skill row (Single Input with X clear button) */}
          <Group gap={8} mb={12} align="center" wrap="nowrap">
            <TextInput
              placeholder={
                selectedCategory
                  ? `Add skill to "${toTitleCase(selectedCategory.name)}"...`
                  : "Select a category first..."
              }
              value={newSkillInput}
              disabled={!selectedCategory}
              onChange={(e) => {
                setNewSkillInput(e.target.value);
                setSkillPage(1);
                if (skillError) setSkillError(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && handleAddSkill()}
              rightSection={
                newSkillInput ? (
                  <CloseButton
                    size="sm"
                    onClick={() => {
                      setNewSkillInput("");
                      setSkillPage(1);
                      if (skillError) setSkillError(null);
                    }}
                    aria-label="Clear skill input"
                  />
                ) : null
              }
              radius="md"
              style={{ flex: 1 }}
              styles={{
                input: {
                  borderColor: "#CBD5E1",
                  fontSize: "0.875rem",
                },
              }}
            />
            <ActionIcon
              variant="default"
              color="gray"
              size={36}
              radius="md"
              disabled={!selectedCategory}
              style={{ borderColor: "#CBD5E1", flexShrink: 0 }}
              onClick={() => {
                setSkillPage(1);
              }}
              title="Search skills"
            >
              <IconSearch size={16} color="#64748B" />
            </ActionIcon>
            <Button
              variant="default"
              className="btn-filter-default"
              radius="md"
              size="sm"
              disabled={!selectedCategory}
              style={{
                flexShrink: 0,
                fontWeight: 600,
                opacity: !selectedCategory ? 0.5 : 1,
                cursor: !selectedCategory ? "not-allowed" : "pointer",
              }}
              onClick={handleAddSkill}
            >
              + Add
            </Button>
          </Group>

          {skillError && (
            <Alert color="red" radius="md" p="xs" mb={12} variant="light">
              <Text size="xs">{skillError}</Text>
            </Alert>
          )}

          {/* Skills List: flex 1 fills the space between the input row and the footer */}
          <Stack gap={8} mb={16} style={{ flex: 1, minHeight: 180 }}>
            {!selectedCategory ? (
              <Box
                p="lg"
                style={{
                  flex: 1,
                  width: "100%",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  color: "#94A3B8",
                }}
              >
                <Text size="sm">Please select a category on the left to view skills.</Text>
              </Box>
            ) : paginatedSkills.length > 0 ? (
              paginatedSkills.map((skill) => {
                const isEditing = editingSkillId === skill.id;

                if (isEditing) {
                  return (
                    <Box
                      key={skill.id}
                      p="xs"
                      style={{
                        borderRadius: 8,
                        border: "1.5px solid #16A34A",
                        backgroundColor: "#F8FAFC",
                      }}
                    >
                      <Group gap={8} align="center" wrap="nowrap">
                        <TextInput
                          value={editSkillName}
                          onChange={(e) => setEditSkillName(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSaveEditSkill()}
                          size="sm"
                          radius="md"
                          style={{ flex: 1 }}
                          autoFocus
                          styles={{
                            input: {
                              borderColor: "#16A34A",
                              fontSize: "0.875rem",
                            },
                          }}
                        />
                        <Button
                          className="btn-modal-confirm"
                          size="xs"
                          radius="md"
                          style={{ backgroundColor: "#16A34A", color: "#FFFFFF", fontWeight: 600 }}
                          onClick={handleSaveEditSkill}
                        >
                          Save
                        </Button>
                        <Button
                          className="btn-modal-cancel"
                          size="xs"
                          radius="md"
                          variant="default"
                          style={{ color: "#475569", fontWeight: 600 }}
                          onClick={cancelEditSkill}
                        >
                          Cancel
                        </Button>
                      </Group>
                    </Box>
                  );
                }

                return (
                  <Box
                    key={skill.id}
                    className={highlightedSkillId === skill.id ? "skill-highlight-new" : undefined}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 8,
                      border: "1px solid #E2E8F0",
                      backgroundColor: "#FFFFFF",
                      transition: highlightedSkillId === skill.id ? "none" : "all 0.15s ease",
                    }}
                  >
                    <Group justify="space-between" align="center" wrap="nowrap">
                      <Group gap={6} align="center" style={{ overflow: "hidden", flex: 1 }}>
                        {/* Skill text case is lower case as requested */}
                        <Text
                          fw={500}
                          size="sm"
                          c="#1E293B"
                          style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        >
                          {skill.name.toLowerCase()}
                        </Text>
                        {highlightedSkillId === skill.id && (
                          <Badge
                            size="xs"
                            radius="sm"
                            style={{
                              backgroundColor: "#16A34A",
                              color: "#FFFFFF",
                              fontWeight: 700,
                              letterSpacing: "0.05em",
                              flexShrink: 0,
                              animation: "newBadgePop 0.3s ease",
                            }}
                          >
                            NEW
                          </Badge>
                        )}
                      </Group>

                      <Group gap={6} wrap="nowrap">
                        <ActionIcon
                          className="btn-modal-cancel"
                          size={32}
                          radius="md"
                          onClick={() => startEditSkill(skill)}
                          title="Edit Skill"
                          aria-label="Edit Skill"
                        >
                          <IconPencil size={16} />
                        </ActionIcon>
                        <Tooltip
                          label={skill.inUse ? "Cannot delete: connected to existing job post(s)" : "Delete Skill"}
                          withArrow
                          position="top"
                        >
                          <Box component="span" style={{ display: "inline-flex" }}>
                            <ActionIcon
                              className="btn-modal-cancel"
                              size={32}
                              radius="md"
                              disabled={skill.inUse}
                              style={skill.inUse ? { opacity: 0.35, cursor: "not-allowed" } : undefined}
                              onClick={() => {
                                setSkillToDelete(skill);
                                setDeleteSkillError(null);
                                setDeleteSkillModalOpen(true);
                              }}
                              title="Delete Skill"
                              aria-label="Delete Skill"
                            >
                              <IconTrash size={16} />
                            </ActionIcon>
                          </Box>
                        </Tooltip>
                      </Group>
                    </Group>
                  </Box>
                );
              })
            ) : (
              <Box
                p="lg"
                style={{
                  flex: 1,
                  width: "100%",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  textAlign: "center",
                  color: "#94A3B8",
                }}
              >
                <Text size="sm">No skills found in this category.</Text>
              </Box>
            )}
          </Stack>

          {/* Skills Pagination */}
          <Group justify="space-between" align="center" pt={8} style={{ borderTop: "1px solid #F1F5F9" }}>
            <Text size="xs" c="#64748B">
              Showing {skillStart}–{skillEnd} of {filteredSkills.length}
            </Text>
            <Group gap={6} align="center">
              <Button
                variant="subtle"
                size="compact-xs"
                color="gray"
                disabled={skillPage <= 1}
                onClick={() => setSkillPage((p) => Math.max(1, p - 1))}
                style={{ fontWeight: 500 }}
              >
                Prev
              </Button>
              <Badge
                variant="outline"
                color="gray"
                radius="sm"
                size="sm"
                styles={{
                  root: {
                    borderColor: "#CBD5E1",
                    color: "#1E293B",
                    fontWeight: 600,
                    textTransform: "none",
                  },
                }}
              >
                {skillPage} / {skillTotalPages}
              </Badge>
              <Button
                variant="subtle"
                size="compact-xs"
                color="gray"
                disabled={skillPage >= skillTotalPages}
                onClick={() => setSkillPage((p) => Math.min(skillTotalPages, p + 1))}
                style={{ fontWeight: 500 }}
              >
                Next
              </Button>
            </Group>
          </Group>
        </Paper>
      </SimpleGrid>

      {/* ── DELETE CATEGORY MODAL (Red Warning) ─────────────── */}
      <Modal
        opened={deleteCatModalOpen}
        onClose={() => setDeleteCatModalOpen(false)}
        title={
          <Group gap={8}>
            <IconAlertTriangle size={22} color="#DC2626" />
            <Text fw={700} c="#DC2626">
              Delete Category
            </Text>
          </Group>
        }
        centered
        radius="md"
      >
        <Stack gap="md">
          <Text size="sm" c="#334155">
            Are you sure you want to delete the category{" "}
            <Text component="span" fw={700} c="#1E293B">
              "{categoryToDelete ? toTitleCase(categoryToDelete.name) : ""}"
            </Text>
            ?
          </Text>

          {categoryToDelete?.inUse ? (
            <Paper
              p="sm"
              radius="md"
              style={{
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <Text size="xs" c="#DC2626" fw={600}>
                🚫 Cannot Delete: This category has skills currently connected to one or more job posts. It cannot be deleted until all related job posts are removed.
              </Text>
            </Paper>
          ) : (
            <Paper
              p="sm"
              radius="md"
              style={{
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <Text size="xs" c="#B91C1C" fw={600}>
                ⚠️ Warning: All related skills ({categoryToDelete?.keys.length || 0} skill
                {categoryToDelete?.keys.length === 1 ? "" : "s"}) will also be permanently deleted.
                This action cannot be undone.
              </Text>
            </Paper>
          )}

          {deleteCatError && (
            <Paper
              p="sm"
              radius="md"
              style={{
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <Text size="xs" c="#DC2626" fw={600}>
                {deleteCatError}
              </Text>
            </Paper>
          )}

          <Group justify="flex-end" gap="sm" mt="xs">
            <Button
              className="btn-modal-cancel"
              radius="md"
              onClick={() => setDeleteCatModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              color="red"
              radius="md"
              loading={isDeletingCat}
              disabled={Boolean(categoryToDelete?.inUse)}
              style={{
                backgroundColor: categoryToDelete?.inUse ? "#94A3B8" : "#DC2626",
                color: "#FFFFFF",
                cursor: categoryToDelete?.inUse ? "not-allowed" : "pointer",
              }}
              onClick={confirmDeleteCategory}
            >
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* ── DELETE SKILL MODAL (Red Warning) ───────────────── */}
      <Modal
        opened={deleteSkillModalOpen}
        onClose={() => setDeleteSkillModalOpen(false)}
        title={
          <Group gap={8}>
            <IconAlertTriangle size={22} color="#DC2626" />
            <Text fw={700} c="#DC2626">
              Delete Skill
            </Text>
          </Group>
        }
        centered
        radius="md"
      >
        <Stack gap="md">
          <Text size="sm" c="#334155">
            Are you sure you want to delete the skill{" "}
            <Text component="span" fw={700} c="#1E293B">
              "{skillToDelete?.name.toLowerCase()}"
            </Text>
            ?
          </Text>

          {skillToDelete?.inUse ? (
            <Paper
              p="sm"
              radius="md"
              style={{
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <Text size="xs" c="#DC2626" fw={600}>
                🚫 Cannot Delete: This skill is currently connected to one or more job posts. It cannot be deleted until all related job posts are removed.
              </Text>
            </Paper>
          ) : (
            <Paper
              p="sm"
              radius="md"
              style={{
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <Text size="xs" c="#B91C1C" fw={600}>
                ⚠️ Warning: This action cannot be undone.
              </Text>
            </Paper>
          )}

          {deleteSkillError && (
            <Paper
              p="sm"
              radius="md"
              style={{
                backgroundColor: "#FEF2F2",
                border: "1px solid #FECACA",
              }}
            >
              <Text size="xs" c="#DC2626" fw={600}>
                {deleteSkillError}
              </Text>
            </Paper>
          )}

          <Group justify="flex-end" gap="sm" mt="xs">
            <Button
              className="btn-modal-cancel"
              radius="md"
              onClick={() => setDeleteSkillModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              color="red"
              radius="md"
              loading={isDeletingSkill}
              disabled={Boolean(skillToDelete?.inUse)}
              style={{
                backgroundColor: skillToDelete?.inUse ? "#94A3B8" : "#DC2626",
                color: "#FFFFFF",
                cursor: skillToDelete?.inUse ? "not-allowed" : "pointer",
              }}
              onClick={confirmDeleteSkill}
            >
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
}