import express from "express";
import {
  getSkills,
  createCategory,
  updateCategory,
  deleteCategory,
  createSkill,
  updateSkill,
  deleteSkill,
} from "../controllers/skillController.js";

const router = express.Router();

router.get("/", getSkills);

// Category routes
router.post("/categories", createCategory);
router.put("/categories/:id", updateCategory);
router.delete("/categories/:id", deleteCategory);

// Skill routes
router.post("/keys", createSkill);
router.put("/keys/:id", updateSkill);
router.delete("/keys/:id", deleteSkill);

export default router;