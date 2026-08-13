import type {Request, Response} from "express";
import { getSkillCategoriesWithKeys } from "../services/skillService.js";
import { handleError } from "../utils/errorResponse.js";

export async function getSkills(req: Request, res: Response){
    try {
        const skills = await getSkillCategoriesWithKeys();
        res.json(skills);
    }
    catch (error){
        handleError(res, error);
    }
}