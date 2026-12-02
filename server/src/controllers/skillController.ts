import type { Request, Response } from "express";
import { handleError } from "./errorResponse.js";
import {
  getSkillCategoriesWithKeys,
  createCategory as createCategoryService,
  updateCategory as updateCategoryService,
  deleteCategory as deleteCategoryService,
  createSkillKey as createSkillKeyService,
  updateSkillKey as updateSkillKeyService,
  deleteSkillKey as deleteSkillKeyService,
} from "../services/skillService.js";

function parseParamId(param: string | string[] | undefined): number {
  const val = Array.isArray(param) ? param[0] : param;
  return Number(val);
}

export async function getSkills(req: Request, res: Response) {
  try {
    const companyId = req.query.companyId ? Number(req.query.companyId) : undefined;
    const skills = await getSkillCategoriesWithKeys(companyId);
    res.json(skills);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function createCategory(req: Request, res: Response) {
  try {
    const { name, companyId } = req.body;
    if (!name || typeof name !== "string") {
      res.status(400).json({ message: "Category name is required." });
      return;
    }
    const cId = Number(companyId);
    if (!cId || isNaN(cId) || cId <= 0) {
      res.status(400).json({ message: "Valid companyId is required." });
      return;
    }
    const category = await createCategoryService({ companyId: cId, rawName: name });
    res.status(201).json(category);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function updateCategory(req: Request, res: Response) {
  try {
    const id = parseParamId(req.params.id);
    const { name } = req.body;
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ message: "Invalid category ID." });
      return;
    }
    if (!name || typeof name !== "string") {
      res.status(400).json({ message: "Category name is required." });
      return;
    }
    const updated = await updateCategoryService({ id, rawName: name });
    res.json(updated);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function deleteCategory(req: Request, res: Response) {
  try {
    const id = parseParamId(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ message: "Invalid category ID." });
      return;
    }
    const result = await deleteCategoryService(id);
    res.json({
      message: "Category and associated skills deleted successfully.",
      ...result,
    });
  } catch (error) {
    handleError({ res, error });
  }
}

export async function createSkill(req: Request, res: Response) {
  try {
    const { skillCategoryId, name } = req.body;
    const catId = Number(skillCategoryId);
    if (isNaN(catId) || catId <= 0) {
      res.status(400).json({ message: "Valid category ID is required." });
      return;
    }
    if (!name || typeof name !== "string") {
      res.status(400).json({ message: "Skill name is required." });
      return;
    }
    const key = await createSkillKeyService({ skillCategoryId: catId, rawName: name });
    res.status(201).json(key);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function updateSkill(req: Request, res: Response) {
  try {
    const id = parseParamId(req.params.id);
    const { name } = req.body;
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ message: "Invalid skill ID." });
      return;
    }
    if (!name || typeof name !== "string") {
      res.status(400).json({ message: "Skill name is required." });
      return;
    }
    const updated = await updateSkillKeyService({ id, rawName: name });
    res.json(updated);
  } catch (error) {
    handleError({ res, error });
  }
}

export async function deleteSkill(req: Request, res: Response) {
  try {
    const id = parseParamId(req.params.id);
    if (isNaN(id) || id <= 0) {
      res.status(400).json({ message: "Invalid skill ID." });
      return;
    }
    await deleteSkillKeyService(id);
    res.json({ message: "Skill deleted successfully." });
  } catch (error) {
    handleError({ res, error });
  }
}