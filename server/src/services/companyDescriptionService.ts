import { updateCompanyCore } from "./companyService.js";

export const MAX_DESCRIPTION_LENGTH = 10000;

// Saves the company description (formatted text). Returns false if the company doesn't exist.
export async function setCompanyDescription({
  id,
  description,
}: {
  id: string | number;
  description: string;
}): Promise<boolean> {
  return updateCompanyCore({ id, data: { description } });
}
