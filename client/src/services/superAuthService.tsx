

const API_BASE_URL = "http://localhost:5000/api";

export interface superAdmin {
	id: number;
	userName: string;
	email: string;
	companyId: number;
}

export interface AuthResponse {
	success?: boolean;
	message?: string;
	admin?: superAdmin;
	email?: string;
	userName?: string;
}

export async function getSuperAdmin(companyId?: number): Promise<superAdmin[]>{
	const url = companyId !== undefined ? `${API_BASE_URL}/superAdmins?companyId=${companyId}` : `${API_BASE_URL}/superAdmins`;
	const response = await fetch(url);
	if (!response.ok) {
		const errorData = await response.json();
		throw new Error(errorData.message || "Failed to fetch superAdmins!")
	}
	return await response.json();
}

export async function loginSuper(
	userName: string,
	email: string,
	password: string
) : Promise<AuthResponse> {
	const response = await fetch(`${API_BASE_URL}/superLogin`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ userName, email, password }),
	});

	const data = await response.json();
	if(!response.ok) {
		throw new Error(data.message || "Invalid userName, email or password");
	}
	return data;
}



