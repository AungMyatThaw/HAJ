import type {Request, Response} from "express";
import { handleError } from "../utils/errorResponse.js";
import { getSkillCategoriesWithKeys } from "../services/skillService.js";

export async function getSkills(req: Request, res: Response){
    try {
        const skills = await getSkillCategoriesWithKeys();
        res.json(skills);
    }
    catch (error){
        handleError(res, error);
    }
}