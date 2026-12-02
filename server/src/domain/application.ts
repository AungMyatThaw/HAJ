// Job applications (people who applied to a job post).

// Status of a new application (also the SQL column default).
export const APPLICATION_STATUS_PENDING = "pending";

// One application as the API returns it.
// "jobId" is a string for backwards compatibility; the database stores jobPostId.
export interface ApplicationData {
  id: number;
  jobId: string;
  name: string;
  email: string;
  phone: string;
  birthDate: string;
  status: string;
  cvPath: string;
  appliedAt: string;
}
