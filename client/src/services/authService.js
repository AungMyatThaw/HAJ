const API_BASE_URL = "http://localhost:5000/api";

export async function getCompanies() {
  const response = await fetch(`${API_BASE_URL}/companies`);
  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(errorData.message || "Failed to fetch companies.");
  }
  return await response.json();
}

export async function registerAdmin(registrationData, logoFile = null) {
  const formData = new FormData();

  Object.entries(registrationData).forEach(([key, value]) => {
    if (value !== null && value !== undefined) {
      formData.append(key, String(value));
    }
  });

  if (logoFile) {
    formData.append("companyLogo", logoFile);
  }

  const response = await fetch(`${API_BASE_URL}/admins`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to register admin.");
  }
  return data;
}

export async function loginAdmin(username, password) {
  const response = await fetch(`${API_BASE_URL}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username, password }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Invalid username or password.");
  }
  return data;
}

export async function forgotPassword(email) {
  const response = await fetch(`${API_BASE_URL}/forgot-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Email address not found.");
  }
  return data;
}

export async function resetPassword(email, password) {
  const response = await fetch(`${API_BASE_URL}/reset-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to reset password.");
  }
  return data;
}
