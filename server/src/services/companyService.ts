// Company use cases.
// Companies, companyImages, locations and job posts live in MySQL (see the
// company and location repositories). Public display selections
// (displayLocationIds/displayImages) are the JSON columns kept on the companies row.

import { ConflictError } from "../domain/errors.js";
import { companyRepository } from "../domain/ports/companyRepository.js";
import { companyFiles } from "../domain/ports/companyFiles.js";
import {
  createLocation,
  deleteLocationById,
  listLocationsByCompanyId,
} from "./locationService.js";
import type { LocationRow } from "../domain/job.js";
import type {
  CompanyRecord,
  CreateCompanyInput,
  UpdateCompanyCoreInput,
} from "../domain/company.js";

export type { CompanyRecord, CreateCompanyInput, UpdateCompanyCoreInput };

export interface CompanyDetail extends CompanyRecord {
  locations: LocationRow[];
}

// The logo lives in uploads/companies/<id>/logo/. If that folder has an image,
// that file wins. The newest file wins. ?v=<time> stops a stale cached logo.
// Also used by companyDisplayService.
export async function findLogoFromFolder(companyId: number): Promise<string | null> {
  const best = await companyFiles.get().findNewestLogoFile(companyId);
  if (!best) return null;
  return `/uploads/companies/${companyId}/logo/${best.name}?v=${Math.round(best.mtimeMs)}`;
}

/** All companies with their gallery URLs, in id order. */
export async function listCompanies(): Promise<CompanyRecord[]> {
  return companyRepository.get().listCompanies();
}

export async function getCompanyRecord(id: string | number): Promise<CompanyRecord | null> {
  const companyId = Number(id);
  if (!Number.isInteger(companyId)) return null;
  return companyRepository.get().findById(companyId);
}

export async function companyRecordExists(id: number): Promise<boolean> {
  return companyRepository.get().exists(id);
}

export async function getCompanyName(id: number): Promise<string | null> {
  return companyRepository.get().findName(id);
}

// The company that owns a job. Null when the job does not exist.
// Used by the CV upload to choose the company folder.
export async function getCompanyIdOfJob(jobId: number): Promise<number | null> {
  return companyRepository.get().findCompanyIdOfJob(jobId);
}

export async function createCompanyRecord(input: CreateCompanyInput): Promise<CompanyRecord> {
  const newId = await companyRepository.get().insert(input);

  const created = await getCompanyRecord(newId);
  if (!created) throw new Error("Failed to load the newly created company.");
  return created;
}

/** Update only the supplied company columns. Used by company and job endpoints. */
// Undo a company that was created a moment ago, when a later step of the
// creation failed. Locations and plans are removed by ON DELETE CASCADE.
// NOTE: admins also CASCADE, so unlink the admin (companyId = NULL) BEFORE this.
export async function removeNewCompanyRecord(companyId: number): Promise<void> {
  await companyRepository.get().deleteById(companyId);
}

export async function updateCompanyCore({
  id,
  data,
}: {
  id: string | number;
  data: UpdateCompanyCoreInput;
}): Promise<boolean> {
  const companyId = Number(id);
  if (!Number.isInteger(companyId)) return false;

  const hasChange =
    data.name !== undefined ||
    data.prefix !== undefined ||
    data.companyPhone !== undefined ||
    data.logo !== undefined ||
    data.description !== undefined;

  if (!hasChange) return await companyRecordExists(companyId);

  return companyRepository.get().updateColumns({ id: companyId, data });
}

export async function getCompanyById(id: string | number): Promise<CompanyDetail | null> {
  const company = await getCompanyRecord(id);
  if (!company) return null;

  // locationService maps the merged DB address into both API address fields.
  const companyLocations = await listLocationsByCompanyId(company.id);

  const folderLogo = await findLogoFromFolder(company.id);
  return {
    ...company,
    logo: folderLogo ?? company.logo,
    locations: companyLocations,
  };
}

export interface AddLocationInput {
  title: string;
  displayAddress: string;
  address?: string;
  postalCodes?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
}

export async function addCompanyLocation({
  companyId,
  data,
}: {
  companyId: string | number;
  data: AddLocationInput;
}): Promise<LocationRow | null> {
  const id = Number(companyId);
  if (!(await companyRecordExists(id))) return null;

  return createLocation({
    companyId: id,
    title: data.title,
    // Accept either incoming name; displayAddress wins when both are supplied.
    displayAddress: data.displayAddress || data.address || "",
    address: data.address,
    postalCodes: data.postalCodes,
    country: data.country,
    latitude: data.latitude,
    longitude: data.longitude,
  });
}

export async function deleteCompanyLocation({
  companyId,
  locationId,
}: {
  companyId: string | number;
  locationId: string | number;
}): Promise<boolean> {
  const id = Number(companyId);
  const locId = Number(locationId);
  if (!(await companyRecordExists(id))) return false;

  const locations = await listLocationsByCompanyId(id);
  const target = locations.find((l) => Number(l.id) === locId);
  if (!target) return false;

  if (locations.length <= 1) {
    throw new ConflictError("Cannot delete the last remaining location for this company");
  }

  // Jobs store a plain copy of the address text, so "in use" compares text.
  const usedByJob = await companyRepository
    .get()
    .isLocationUsedByJob({ companyId: id, displayAddress: target.displayAddress });
  if (usedByJob) {
    throw new ConflictError("This location is used by an active job post and can't be deleted");
  }

  return deleteLocationById({ companyId: id, locationId: locId });
}

export async function getCompanyImageCount(id: string | number): Promise<number> {
  const companyId = Number(id);
  return companyRepository.get().countImages(companyId);
}

export async function addCompanyImages({
  id,
  filePaths,
}: {
  id: string | number;
  filePaths: string[];
}): Promise<CompanyRecord | null> {
  const companyId = Number(id);
  if (!(await companyRecordExists(companyId))) return null;
  if (filePaths.length === 0) return getCompanyRecord(companyId);

  await companyRepository.get().insertImages({ companyId, urls: filePaths });
  return getCompanyRecord(companyId);
}

export async function deleteCompanyImage({
  id,
  imagePath,
}: {
  id: string | number;
  imagePath: string;
}): Promise<CompanyRecord | null> {
  const companyId = Number(id);
  if (!(await companyRecordExists(companyId))) return null;

  if (await companyRepository.get().isImageUsedByJob({ companyId, imagePath })) {
    throw new ConflictError("This image is used by an active job post and can't be deleted");
  }

  const deleted = await companyRepository.get().deleteImage({ companyId, url: imagePath });

  // Delete the file only when it was really this company's gallery image
  // (a row was deleted). The file port also checks the path stays inside
  // this company's upload folder.
  if (deleted) {
    await companyFiles.get().deleteCompanyUpload({ companyId, imagePath });
  }

  return getCompanyRecord(companyId);
}

export interface UpdateCompanyInput {
  name?: string;
  companyPhone?: string;
  logo?: string;
}

export async function updateCompanyFull({
  id,
  data,
}: {
  id: string | number;
  data: UpdateCompanyInput;
}): Promise<CompanyDetail | null> {
  const updated = await updateCompanyCore({
    id,
    data: {
      name: data.name,
      companyPhone: data.companyPhone,
      logo: data.logo === undefined ? undefined : data.logo || null,
    },
  });
  if (!updated) return null;
  return getCompanyById(id);
}
