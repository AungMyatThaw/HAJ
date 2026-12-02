// Skill categories, skill keys and job skills (API: skill sets).
// SQL lives in infrastructure/mysql/skillRepository.ts.

import { InvalidInputError, NotFoundError } from "../domain/errors.js";
import type { SkillCategoryRow, SkillKeyRow, SkillSetRow } from "../domain/job.js";
import { skillRepository } from "../domain/ports/skillRepository.js";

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

export async function listSkillCategories(): Promise<SkillCategoryRow[]> {
  return skillRepository.get().listCategories();
}

export async function listSkillKeys(): Promise<SkillKeyRow[]> {
  return skillRepository.get().listSkillKeys();
}

export async function listSkillSets(): Promise<SkillSetRow[]> {
  return skillRepository.get().listSkillSets();
}

export async function listSkillCategoryIdsByCompany(companyId: number): Promise<number[]> {
  return skillRepository.get().listCategoryIdsByCompany({ companyId });
}

export async function listSkillKeyIdsByCategoryIds(categoryIds: number[]): Promise<number[]> {
  if (categoryIds.length === 0) return [];
  return skillRepository.get().listSkillKeyIdsByCategoryIds({ categoryIds });
}

// Skill keys referenced by at least one job post.
export async function listUsedSkillKeyIds(): Promise<Set<number>> {
  return skillRepository.get().listUsedSkillKeyIds();
}

export async function getSkillCategoriesWithKeys(
  companyId?: number
): Promise<SkillCategoryWithKeys[]> {
  const [categories, keys, usedKeyIds] = await Promise.all([
    listSkillCategories(),
    listSkillKeys(),
    listUsedSkillKeyIds(),
  ]);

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
        inUse: usedKeyIds.has(Number(k.id)),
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

export async function createCategory({
  companyId,
  rawName,
}: {
  companyId: number;
  rawName: string;
}): Promise<SkillCategoryRow> {
  const name = toTitleCase(rawName);
  if (!name) {
    throw new InvalidInputError("Category name cannot be empty.");
  }
  if (!companyId || companyId <= 0) {
    throw new InvalidInputError("Company ID is required.");
  }

  const repo = skillRepository.get();
  if (await repo.categoryNameExists({ companyId, name })) {
    throw new InvalidInputError("Category with this name already exists for this company.");
  }

  const id = await repo.insertCategory({ companyId, name });
  return { id, companyId, name };
}

export async function updateCategory({
  id,
  rawName,
}: {
  id: number;
  rawName: string;
}): Promise<SkillCategoryRow> {
  const name = toTitleCase(rawName);
  if (!name) {
    throw new InvalidInputError("Category name cannot be empty.");
  }

  const repo = skillRepository.get();
  const target = await repo.findCategoryById({ id });
  if (!target) {
    throw new InvalidInputError("Category not found.");
  }

  if (await repo.otherCategoryNameExists({ id, companyId: target.companyId, name })) {
    throw new InvalidInputError("Category with this name already exists for this company.");
  }

  await repo.updateCategoryName({ id, name });
  return { ...target, name };
}

export async function deleteCategory(id: number): Promise<{ deletedKeyCount: number }> {
  const repo = skillRepository.get();
  const category = await repo.findCategoryById({ id });
  if (!category) {
    throw new InvalidInputError("Category not found.");
  }

  const removedKeys = await repo.listSkillKeyIdsByCategory({ categoryId: id });

  // A category cannot be removed while any of its keys is attached to a job.
  if (await repo.isCategoryUsedByJobs({ categoryId: id })) {
    throw new InvalidInputError("Cannot delete this category because it is connected to existing job post(s).");
  }

  // SQL cascades skillKeys; skillKeys cascade any remaining jobSkills rows.
  await repo.deleteCategory({ id });
  return { deletedKeyCount: removedKeys.length };
}

export async function createSkillKey({
  skillCategoryId,
  rawName,
}: {
  skillCategoryId: number;
  rawName: string;
}): Promise<SkillKeyRow> {
  const name = rawName.trim();
  if (!name) {
    throw new InvalidInputError("Skill name cannot be empty.");
  }

  const repo = skillRepository.get();
  if (!(await repo.categoryExists({ id: skillCategoryId }))) {
    throw new InvalidInputError("Category does not exist.");
  }

  if (await repo.skillKeyNameExists({ skillCategoryId, name })) {
    throw new InvalidInputError("Skill with this name already exists in this category.");
  }

  const id = await repo.insertSkillKey({ skillCategoryId, name });
  return { id, skillCategoryId, name };
}

export async function updateSkillKey({
  id,
  rawName,
}: {
  id: number;
  rawName: string;
}): Promise<SkillKeyRow> {
  const name = rawName.trim();
  if (!name) {
    throw new InvalidInputError("Skill name cannot be empty.");
  }

  const repo = skillRepository.get();
  const target = await repo.findSkillKeyById({ id });
  if (!target) {
    throw new InvalidInputError("Skill not found.");
  }

  if (await repo.otherSkillKeyNameExists({ id, skillCategoryId: target.skillCategoryId, name })) {
    throw new InvalidInputError("Skill with this name already exists in this category.");
  }

  await repo.updateSkillKeyName({ id, name });
  return { ...target, name };
}

export async function deleteSkillKey(id: number): Promise<void> {
  const repo = skillRepository.get();
  const key = await repo.findSkillKeyById({ id });
  if (!key) {
    throw new NotFoundError("Skill not found.");
  }

  if (await repo.isSkillKeyUsedByJobs({ id })) {
    throw new InvalidInputError("Cannot delete this skill because it is connected to existing job post(s).");
  }

  // SQL cascades any remaining jobSkills rows for this key.
  await repo.deleteSkillKey({ id });
}
