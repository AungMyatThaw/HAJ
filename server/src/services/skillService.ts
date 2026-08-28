import { readTable } from "../utils/jsonDB.js";
import type { SkillCategoryRow, SkillKeyRow } from "../types/job.js";

export interface SkillCategoryWithKeys {
  id: number;
  name: string;
  keys: { id: number; name: string }[];
}

export async function getSkillCategoriesWithKeys(): Promise<SkillCategoryWithKeys[]> {
  const [categories, keys] = await Promise.all([
    readTable<SkillCategoryRow>("skillcategories"),
    readTable<SkillKeyRow>("skillkeys"),
  ]);

  return categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    keys: keys
      .filter((k) => k.skillCategoryId === cat.id)
      .map((k) => ({ id: k.id, name: k.name })),
  }));
}