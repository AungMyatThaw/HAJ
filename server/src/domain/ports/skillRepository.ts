import { definePort } from "../port.js";
import type { SkillCategoryRow, SkillKeyRow, SkillSetRow } from "../job.js";

// Reads and writes skill categories, skill keys and job skills.
// The real one is infrastructure/mysql/skillRepository.ts.
export interface SkillRepository {
  listCategories(): Promise<SkillCategoryRow[]>;
  listSkillKeys(): Promise<SkillKeyRow[]>;
  listSkillSets(): Promise<SkillSetRow[]>;
  listCategoryIdsByCompany(input: { companyId: number }): Promise<number[]>;
  // categoryIds must not be empty.
  listSkillKeyIdsByCategoryIds(input: { categoryIds: number[] }): Promise<number[]>;
  // Skill keys used by at least one job post.
  listUsedSkillKeyIds(): Promise<Set<number>>;

  findCategoryById(input: { id: number }): Promise<SkillCategoryRow | null>;
  categoryExists(input: { id: number }): Promise<boolean>;
  // Same name (any case) in this company?
  categoryNameExists(input: { companyId: number; name: string }): Promise<boolean>;
  // Same name (any case) in this company, on a category other than `id`?
  otherCategoryNameExists(input: { id: number; companyId: number; name: string }): Promise<boolean>;
  // Returns the new id.
  insertCategory(input: { companyId: number; name: string }): Promise<number>;
  updateCategoryName(input: { id: number; name: string }): Promise<void>;
  listSkillKeyIdsByCategory(input: { categoryId: number }): Promise<number[]>;
  // Is any key of this category attached to a job?
  isCategoryUsedByJobs(input: { categoryId: number }): Promise<boolean>;
  deleteCategory(input: { id: number }): Promise<void>;

  findSkillKeyById(input: { id: number }): Promise<SkillKeyRow | null>;
  // Same name (any case) in this category?
  skillKeyNameExists(input: { skillCategoryId: number; name: string }): Promise<boolean>;
  // Same name (any case) in this category, on a key other than `id`?
  otherSkillKeyNameExists(input: { id: number; skillCategoryId: number; name: string }): Promise<boolean>;
  // Returns the new id.
  insertSkillKey(input: { skillCategoryId: number; name: string }): Promise<number>;
  updateSkillKeyName(input: { id: number; name: string }): Promise<void>;
  isSkillKeyUsedByJobs(input: { id: number }): Promise<boolean>;
  deleteSkillKey(input: { id: number }): Promise<void>;
}

export const skillRepository = definePort<SkillRepository>("SkillRepository");
