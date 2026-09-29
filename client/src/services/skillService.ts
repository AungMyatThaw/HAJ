const API_BASE_URL = "http://localhost:5000/api";

export interface SkillItem {
  id: number;
  name: string;
  inUse?: boolean;
}

export interface SkillCategoryItem {
  id: number;
  companyId?: number;
  name: string;
  inUse?: boolean;
  keys: SkillItem[];
}

export async function fetchSkills(companyId?: number): Promise<SkillCategoryItem[]> {
  const url = companyId ? `${API_BASE_URL}/skills?companyId=${companyId}` : `${API_BASE_URL}/skills`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error("Failed to fetch skills");
  }
  return res.json();
}

export async function createCategory(companyId: number, name: string): Promise<{ id: number; companyId: number; name: string }> {
  const res = await fetch(`${API_BASE_URL}/skills/categories`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companyId, name }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Failed to create category");
  }
  return data;
}

export async function updateCategory(id: number, name: string): Promise<{ id: number; name: string }> {
  const res = await fetch(`${API_BASE_URL}/skills/categories/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Failed to update category");
  }
  return data;
}

export async function deleteCategory(id: number): Promise<{ message: string; deletedKeyCount?: number }> {
  const res = await fetch(`${API_BASE_URL}/skills/categories/${id}`, {
    method: "DELETE",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Failed to delete category");
  }
  return data;
}

export async function createSkill(skillCategoryId: number, name: string): Promise<{ id: number; skillCategoryId: number; name: string }> {
  const res = await fetch(`${API_BASE_URL}/skills/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ skillCategoryId, name }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Failed to create skill");
  }
  return data;
}

export async function updateSkill(id: number, name: string): Promise<{ id: number; name: string }> {
  const res = await fetch(`${API_BASE_URL}/skills/keys/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Failed to update skill");
  }
  return data;
}

export async function deleteSkill(id: number): Promise<{ message: string }> {
  const res = await fetch(`${API_BASE_URL}/skills/keys/${id}`, {
    method: "DELETE",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Failed to delete skill");
  }
  return data;
}
