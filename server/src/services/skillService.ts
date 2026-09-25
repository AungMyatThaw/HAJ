import { readTable, writeTable } from "../utils/jsonDB.js";
import { AppError } from "../utils/errorResponse.js";
import type { SkillCategoryRow, SkillKeyRow, SkillSetRow } from "../types/job.js";

export interface SkillCategoryWithKeys {
  id: number;
  companyId: number;
  name: string;
  keys: { id: number; name: string }[];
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
  const [categories, keys] = await Promise.all([
    readTable<SkillCategoryRow>("skillcategories"),
    readTable<SkillKeyRow>("skillkeys"),
  ]);

  const filteredCategories =
    companyId !== undefined && companyId > 0
      ? categories.filter((cat) => Number(cat.companyId) === Number(companyId))
      : categories;

  return filteredCategories.map((cat) => ({
    id: cat.id,
    companyId: cat.companyId,
    name: cat.name,
    keys: keys
      .filter((k) => k.skillCategoryId === cat.id)
      .map((k) => ({ id: k.id, name: k.name })),
  }));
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
  const [categories, keys, skillsets] = await Promise.all([
    readTable<SkillCategoryRow>("skillcategories"),
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillSetRow>("skillsets"),
  ]);

  const catIndex = categories.findIndex((c) => c.id === id);
  if (catIndex === -1) {
    throw new AppError("Category not found.");
  }

  const removedKeys = keys.filter((k) => k.skillCategoryId === id);
  const removedKeyIds = new Set(removedKeys.map((k) => k.id));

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
  const [keys, skillsets] = await Promise.all([
    readTable<SkillKeyRow>("skillkeys"),
    readTable<SkillSetRow>("skillsets"),
  ]);

  const keyIndex = keys.findIndex((k) => k.id === id);
  if (keyIndex === -1) {
    throw new AppError("Skill not found.");
  }

  const updatedKeys = keys.filter((k) => k.id !== id);
  const updatedSkillsets = skillsets.filter((s) => s.skillKeyId !== id);

  await Promise.all([
    writeTable("skillkeys", updatedKeys),
    writeTable("skillsets", updatedSkillsets),
  ]);
}