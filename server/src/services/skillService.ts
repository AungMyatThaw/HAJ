import { readTable, writeTable } from "../utils/jsonDB.js";
import { AppError } from "../utils/errorResponse.js";
import type { SkillCategoryRow, SkillKeyRow, SkillSetRow } from "../types/job.js";

export interface SkillCategoryWithKeys {
  id: number;
  companyId: number;
  name: string;
  inUse?: boolean;
  keys: { id: number; name: string; inUse?: boolean }[];
}

export function toTitleCase(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return "";
      // If word contains special characters like & or /, keep them intact
      if (word === "&" || word === "/") return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export async function getSkillCategoriesWithKeys(companyId?: number): Promise<SkillCategoryWithKeys[]> {
  const [categories, keys, skillsets, jobs] = await Promise.all([
    readTable<SkillCategoryRow>("skillcategories"),
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillSetRow>("skillsets"),
    readTable<{ id: number }>("jobposts"),
  ]);

  const existingJobIds = new Set(jobs.map((j) => Number(j.id)));
  const inUseSkillKeyIds = new Set(
    skillsets
      .filter((s) => existingJobIds.has(Number(s.jobPostId)))
      .map((s) => Number(s.skillKeyId))
  );

  const filteredCategories =
    companyId !== undefined && companyId > 0
      ? categories.filter((cat) => Number(cat.companyId) === Number(companyId))
      : categories;

  return filteredCategories.map((cat) => {
    const catKeys = keys
      .filter((k) => k.skillCategoryId === cat.id)
      .map((k) => ({
        id: k.id,
        name: k.name,
        inUse: inUseSkillKeyIds.has(Number(k.id)),
      }));

    const catInUse = catKeys.some((k) => k.inUse);

    return {
      id: cat.id,
      companyId: cat.companyId,
      name: cat.name,
      inUse: catInUse,
      keys: catKeys,
    };
  });
}

export async function createCategory(companyId: number, rawName: string): Promise<SkillCategoryRow> {
  const name = toTitleCase(rawName);
  if (!name) {
    throw new AppError("Category name cannot be empty.");
  }
  if (!companyId || companyId <= 0) {
    throw new AppError("Company ID is required.");
  }

  const categories = await readTable<SkillCategoryRow>("skillcategories");
  const exists = categories.some(
    (c) => Number(c.companyId) === Number(companyId) && c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (exists) {
    throw new AppError("Category with this name already exists for this company.");
  }

  const newId = categories.length > 0 ? Math.max(...categories.map((c) => c.id)) + 1 : 1;
  const newCategory: SkillCategoryRow = { id: newId, companyId, name };
  categories.push(newCategory);
  await writeTable("skillcategories", categories);
  return newCategory;
}

export async function updateCategory(id: number, rawName: string): Promise<SkillCategoryRow> {
  const name = toTitleCase(rawName);
  if (!name) {
    throw new AppError("Category name cannot be empty.");
  }

  const categories = await readTable<SkillCategoryRow>("skillcategories");
  const catIndex = categories.findIndex((c) => c.id === id);
  if (catIndex === -1) {
    throw new AppError("Category not found.");
  }

  const targetCategory = categories[catIndex];
  const duplicate = categories.some(
    (c) =>
      c.id !== id &&
      Number(c.companyId) === Number(targetCategory.companyId) &&
      c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new AppError("Category with this name already exists for this company.");
  }

  categories[catIndex].name = name;
  await writeTable("skillcategories", categories);
  return categories[catIndex];
}

export async function deleteCategory(id: number): Promise<{ deletedKeyCount: number }> {
  const [categories, keys, skillsets, jobs] = await Promise.all([
    readTable<SkillCategoryRow>("skillcategories"),
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillSetRow>("skillsets"),
    readTable<{ id: number }>("jobposts"),
  ]);

  const catIndex = categories.findIndex((c) => c.id === id);
  if (catIndex === -1) {
    throw new AppError("Category not found.");
  }

  const existingJobIds = new Set(jobs.map((j) => Number(j.id)));
  const removedKeys = keys.filter((k) => k.skillCategoryId === id);
  const removedKeyIds = new Set(removedKeys.map((k) => k.id));

  // Check if any skill in this category is connected to an existing job post (active or inactive)
  const isUsedInJob = skillsets.some(
    (s) => removedKeyIds.has(Number(s.skillKeyId)) && existingJobIds.has(Number(s.jobPostId))
  );

  if (isUsedInJob) {
    throw new AppError(
      "Cannot delete this category because it is connected to existing job post(s).",
      400
    );
  }

  const updatedCategories = categories.filter((c) => c.id !== id);
  const updatedKeys = keys.filter((k) => k.skillCategoryId !== id);
  const updatedSkillsets = skillsets.filter((s) => !removedKeyIds.has(s.skillKeyId));

  await Promise.all([
    writeTable("skillcategories", updatedCategories),
    writeTable("skillkeys", updatedKeys),
    writeTable("skillsets", updatedSkillsets),
  ]);

  return { deletedKeyCount: removedKeys.length };
}

export async function createSkillKey(skillCategoryId: number, rawName: string): Promise<SkillKeyRow> {
  const name = rawName.trim();
  if (!name) {
    throw new AppError("Skill name cannot be empty.");
  }

  const [categories, keys] = await Promise.all([
    readTable<SkillCategoryRow>("skillcategories"),
    readTable<SkillKeyRow>("skillkeys"),
  ]);

  const categoryExists = categories.some((c) => c.id === skillCategoryId);
  if (!categoryExists) {
    throw new AppError("Category does not exist.");
  }

  const exists = keys.some(
    (k) => k.skillCategoryId === skillCategoryId && k.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (exists) {
    throw new AppError("Skill with this name already exists in this category.");
  }

  const newId = keys.length > 0 ? Math.max(...keys.map((k) => k.id)) + 1 : 1;
  const newKey: SkillKeyRow = {
    id: newId,
    skillCategoryId,
    name,
  };
  keys.push(newKey);
  await writeTable("skillkeys", keys);
  return newKey;
}

export async function updateSkillKey(id: number, rawName: string): Promise<SkillKeyRow> {
  const name = rawName.trim();
  if (!name) {
    throw new AppError("Skill name cannot be empty.");
  }

  const keys = await readTable<SkillKeyRow>("skillkeys");
  const keyIndex = keys.findIndex((k) => k.id === id);
  if (keyIndex === -1) {
    throw new AppError("Skill not found.");
  }

  const targetKey = keys[keyIndex];
  const duplicate = keys.some(
    (k) =>
      k.id !== id &&
      k.skillCategoryId === targetKey.skillCategoryId &&
      k.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new AppError("Skill with this name already exists in this category.");
  }

  keys[keyIndex].name = name;
  await writeTable("skillkeys", keys);
  return keys[keyIndex];
}

export async function deleteSkillKey(id: number): Promise<void> {
  const [keys, skillsets, jobs] = await Promise.all([
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillSetRow>("skillsets"),
    readTable<{ id: number }>("jobposts"),
  ]);

  const keyIndex = keys.findIndex((k) => k.id === id);
  if (keyIndex === -1) {
    throw new AppError("Skill not found.", 404);
  }

  const existingJobIds = new Set(jobs.map((j) => Number(j.id)));

  // Check if this skill is connected to an existing job post (active or inactive)
  const isUsedInJob = skillsets.some(
    (s) => Number(s.skillKeyId) === id && existingJobIds.has(Number(s.jobPostId))
  );

  if (isUsedInJob) {
    throw new AppError(
      "Cannot delete this skill because it is connected to existing job post(s).",
      400
    );
  }

  const updatedKeys = keys.filter((k) => k.id !== id);
  const updatedSkillsets = skillsets.filter((s) => s.skillKeyId !== id);

  await Promise.all([
    writeTable("skillkeys", updatedKeys),
    writeTable("skillsets", updatedSkillsets),
  ]);
}