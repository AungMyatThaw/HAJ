/**
 * ============================================================================
 * JKT RECRUITMENT SITE - ADMIN & COMPANY REGISTRATION PROCESS
 * ============================================================================
 * 
 * NOTE & ARCHITECTURE OVERVIEW:
 * JKT handles and manages the registration page and account creation.
 * 
 * If other companies want to use this Job Portal Management System:
 * 1. They must provide their information:
 *    - Company Information: Company Name, Phone Number, Company Logo
 *    - Admin Information: Admin Name / Username, Email Address
 * 
 * 2. JKT will create the Admin Account and set up the Company Profile using this page.
 * 
 * 3. JKT will give the Admin Account login information and access to the company's login page (/login).
 * ============================================================================
 */

import React, { useState, useEffect } from "react";
import {
  Container,
  Paper,
  Title,
  Text,
  TextInput,
  Button,
  Select,
  Group,
  Box,
  Alert,
  Divider,
  CloseButton,
  FileInput,
  Image,
} from "@mantine/core";
import { getCompanies, getAdmins, registerAdmin, type Company, type AdminUser } from "../services/authService";

// Custom Eye Icons for Password Visibility Toggle
const EyeIcon = ({ size = 16 }: { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = ({ size = 16 }: { size?: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.52 13.52 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
    <line x1="2" y1="2" x2="22" y2="22" />
  </svg>
);

interface RegisterFormErrors {
  selectedCompanyId?: string | null;
  companyName?: string | null;
  username?: string | null;
  email?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
  general?: string | null;
}

export default function RegisterPage() {
  // Form selections
  const [companyType, setCompanyType] = useState<string>("existing"); // "existing" or "new"
  const [companies, setCompanies] = useState<Company[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [fetchingCompanies, setFetchingCompanies] = useState(false);

  // Input states
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>("");
  const [companyName, setCompanyName] = useState("");
  const [companyLogo, setCompanyLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Create ObjectURL preview for selected company logo
  useEffect(() => {
    if (companyLogo) {
      const url = URL.createObjectURL(companyLogo);
      setLogoPreview(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setLogoPreview(null);
    }
  }, [companyLogo]);

  const handleCompanyNameChange = (value: string) => {
    setCompanyName(value);
    const trimmed = value.trim().toLowerCase();
    if (trimmed) {
      const exists = companies.some(
        (c) => c.name.toLowerCase().trim() === trimmed
      );
      if (exists) {
        setErrors((prev) => ({
          ...prev,
          companyName: "Company name already exists.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, companyName: null }));
      }
    } else {
      setErrors((prev) => ({ ...prev, companyName: null }));
    }
  };

  const handlePhoneNumberChange = (value: string) => {
    // Only allow numbers, +, -, (), and spaces (disallow letters a-z/A-Z)
    const sanitized = value.replace(/[^0-9+\s()-]/g, "");
    setPhoneNumber(sanitized);
  };

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      setErrors((prev) => ({ ...prev, username: null }));
    } else {
      const isTaken = admins.some(
        (a) => a.username?.toLowerCase().trim() === trimmed
      );
      if (isTaken) {
        setErrors((prev) => ({
          ...prev,
          username: "Username is already taken.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, username: null }));
      }
    }
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    const trimmed = value.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmed) {
      setErrors((prev) => ({ ...prev, email: null }));
    } else if (!emailRegex.test(trimmed)) {
      setErrors((prev) => ({
        ...prev,
        email: "Please enter a valid email address.",
      }));
    } else {
      const isRegistered = admins.some(
        (a) => a.email?.toLowerCase().trim() === trimmed
      );
      if (isRegistered) {
        setErrors((prev) => ({
          ...prev,
          email: "Email is already registered.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, email: null }));
      }
    }
  };

  const handlePasswordChange = (val: string) => {
    setPassword(val);
    if (!val) {
      setErrors((prev) => ({ ...prev, password: null }));
    } else if (val.length < 8) {
      setErrors((prev) => ({
        ...prev,
        password: "Password must be at least 8 characters long.",
      }));
    } else {
      setErrors((prev) => ({ ...prev, password: null }));
    }

    if (confirmPassword) {
      if (val !== confirmPassword) {
        setErrors((prev) => ({
          ...prev,
          confirmPassword: "Passwords do not match.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, confirmPassword: null }));
      }
    }
  };

  const handleConfirmPasswordChange = (val: string) => {
    setConfirmPassword(val);
    if (!val) {
      setErrors((prev) => ({ ...prev, confirmPassword: null }));
    } else if (val !== password) {
      setErrors((prev) => ({
        ...prev,
        confirmPassword: "Passwords do not match.",
      }));
    } else {
      setErrors((prev) => ({ ...prev, confirmPassword: null }));
    }
  };

  // UI state
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [success, setSuccess] = useState(false);

  // Password visibility states
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);

  const loadInitialData = async () => {
    setFetchingCompanies(true);
    try {
      const [companiesData, adminsData] = await Promise.all([
        getCompanies(),
        getAdmins(),
      ]);
      setCompanies(companiesData);
      setAdmins(adminsData);
    } catch (err) {
      console.error("Failed to load initial data:", err);
    } finally {
      setFetchingCompanies(false);
    }
  };

  // Fetch companies and admins for validation
  useEffect(() => {
    loadInitialData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSuccess(false);

    const clientErrors: RegisterFormErrors = {};

    if (password !== confirmPassword) {
      clientErrors.confirmPassword = "Passwords do not match.";
    }

    if (companyType === "existing" && !selectedCompanyId) {
      clientErrors.selectedCompanyId = "Please select an existing company.";
    }

    if (companyType === "new") {
      if (!companyName.trim()) {
        clientErrors.companyName = "Please enter a company name.";
      } else if (
        companies.some(
          (c) => c.name.toLowerCase().trim() === companyName.trim().toLowerCase()
        )
      ) {
        clientErrors.companyName = "Company name already exists.";
      }
    }

    if (!username.trim()) {
      clientErrors.username = "Username is required.";
    } else if (
      admins.some(
        (a) => a.username?.toLowerCase().trim() === username.trim().toLowerCase()
      )
    ) {
      clientErrors.username = "Username is already taken.";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      clientErrors.email = "Email address is required.";
    } else if (!emailRegex.test(email.trim())) {
      clientErrors.email = "Please enter a valid email address.";
    } else if (
      admins.some(
        (a) => a.email?.toLowerCase().trim() === email.trim().toLowerCase()
      )
    ) {
      clientErrors.email = "Email is already registered.";
    }

    if (!password) {
      clientErrors.password = "Password is required.";
    } else if (password.length < 8) {
      clientErrors.password = "Password must be at least 8 characters long.";
    }

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setLoading(true);

    const payload = {
      companyType,
      companyId: companyType === "existing" && selectedCompanyId ? parseInt(selectedCompanyId) : null,
      companyName: companyType === "new" ? companyName.trim() : null,
      phoneNumber: companyType === "new" ? phoneNumber.trim() : null,
      username: username.trim(),
      email: email.trim(),
      password,
      confirmPassword,
    };

    try {
      await registerAdmin(payload, companyType === "new" ? companyLogo : null);
      setSuccess(true);
      // Reset form
      setCompanyName("");
      setCompanyLogo(null);
      setPhoneNumber("");
      setUsername("");
      setEmail("");
      setPassword("");
      setConfirmPassword("");
      setSelectedCompanyId("");
      setPasswordVisible(false);
      setConfirmPasswordVisible(false);

      // Reload companies and admins to update the list for validation
      await loadInitialData();
    } catch (err: any) {
      const msg = err.message || "";
      if (msg.toLowerCase().includes("username is already taken")) {
        setErrors({ username: msg });
      } else if (msg.toLowerCase().includes("email is already registered")) {
        setErrors({ email: msg });
      } else if (msg.toLowerCase().includes("passwords do not match")) {
        setErrors({ confirmPassword: msg });
      } else if (
        msg.toLowerCase().includes("company name is required") ||
        msg.toLowerCase().includes("company name already exists")
      ) {
        setErrors({ companyName: msg });
      } else if (
        msg.toLowerCase().includes("select an existing company") ||
        msg.toLowerCase().includes("company does not exist")
      ) {
        setErrors({ selectedCompanyId: msg });
      } else {
        setErrors({ general: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  const selectData = companies.map((c) => ({
    value: c.id.toString(),
    label: c.name,
  }));

  return (
    <Box
      style={{
        backgroundColor: "#16A34A",
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Decorative blurred background blobs */}
      <Box
        style={{
          position: "absolute",
          width: "350px",
          height: "350px",
          borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.15)",
          filter: "blur(50px)",
          top: "-50px",
          right: "-50px",
          pointerEvents: "none",
        }}
      />
      <Box
        style={{
          position: "absolute",
          width: "450px",
          height: "450px",
          borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.1)",
          filter: "blur(60px)",
          bottom: "-150px",
          left: "-150px",
          pointerEvents: "none",
        }}
      />

      <Container size={560} style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: "560px" }}>
        <Title
          ta="center"
          style={{
            fontFamily: "Greycliff CF, sans-serif",
            fontWeight: 900,
            color: "#FFFFFF",
          }}
        >
          Admin Registration
        </Title>
        <Text size="sm" ta="center" mt={5} style={{ color: "#DCFCE7" }}>
          Register a new administration profile and company profile
        </Text>

        <Paper
          withBorder
          shadow="xl"
          p={30}
          mt={30}
          radius="md"
          style={{
            backgroundColor: "#ffffff",
            border: "1px solid rgba(255, 255, 255, 0.6)",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          {errors.general && (
            <Alert color="red" title="Registration Failed" mb={20} radius="md">
              {errors.general}
            </Alert>
          )}

          {success && (
            <Alert color="green" title="Registration Successful!" mb={20} radius="md">
              Your admin profile has been registered successfully. If you want to login, please navigate to the `/login` URL in your browser's address bar.
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <Text size="md" fw={600} mb={15} style={{ color: "#16A34A", textAlign: "center" }}>
              Company Information
            </Text>

            <Group grow mb={20} gap={6} style={{ backgroundColor: "#F1F5F9", padding: "4px", borderRadius: "8px" }}>
              <Button
                variant={companyType === "existing" ? "filled" : "subtle"}
                color={companyType === "existing" ? "blue" : "gray"}
                onClick={() => setCompanyType("existing")}
                radius="md"
                size="sm"
                px="xs"
                style={{
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  color: companyType === "existing" ? "#FFFFFF" : "#475569",
                  backgroundColor: companyType === "existing" ? "#2563EB" : "transparent",
                }}
              >
                Select Existing Company
              </Button>
              <Button
                variant={companyType === "new" ? "filled" : "subtle"}
                color={companyType === "new" ? "blue" : "gray"}
                onClick={() => setCompanyType("new")}
                radius="md"
                size="sm"
                px="xs"
                style={{
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  color: companyType === "new" ? "#FFFFFF" : "#475569",
                  backgroundColor: companyType === "new" ? "#2563EB" : "transparent",
                }}
              >
                Create New Company
              </Button>
            </Group>

            {companyType === "existing" ? (
              <Select
                label="Choose Company"
                placeholder={fetchingCompanies ? "Fetching companies..." : "Search or select company"}
                data={selectData}
                value={selectedCompanyId}
                onChange={(value) => {
                  setSelectedCompanyId(value);
                  if (errors.selectedCompanyId) {
                    setErrors({ ...errors, selectedCompanyId: null });
                  }
                }}
                disabled={fetchingCompanies}
                error={errors.selectedCompanyId}
                required
                mb="md"
                clearable={!!selectedCompanyId}
                searchable
                nothingFoundMessage="No matching company found"
                maxDropdownHeight={200}
              />
            ) : (
              <>
                <TextInput
                  label="Company Name"
                  placeholder="New Company Name"
                  value={companyName}
                  onChange={(e) => handleCompanyNameChange(e.target.value)}
                  error={errors.companyName}
                  required
                  mb="md"
                  rightSection={
                    companyName ? (
                      <CloseButton
                        aria-label="Clear company name"
                        onClick={() => handleCompanyNameChange("")}
                      />
                    ) : null
                  }
                />
                <FileInput
                  label="Company Logo"
                  placeholder="Choose logo image file"
                  accept="image/png,image/jpeg,image/jpg,image/gif,image/webp,image/svg+xml"
                  value={companyLogo}
                  onChange={setCompanyLogo}
                  mb={logoPreview ? "xs" : "md"}
                  clearable
                />
                {logoPreview && (
                  <Box mb="md" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "8px 12px", backgroundColor: "#F8FAFC", borderRadius: "8px", border: "1px solid #E2E8F0", width: "100%", boxSizing: "border-box", overflow: "hidden" }}>
                    <Image
                      src={logoPreview}
                      alt="Company logo preview"
                      w={48}
                      h={48}
                      fit="cover"
                      radius="md"
                      style={{ border: "1px solid #CBD5E1", flexShrink: 0 }}
                    />
                    <Box style={{ minWidth: 0, flex: 1 }}>
                      <Text size="xs" fw={600} c="#1E293B">Logo Preview</Text>
                      <Text size="xs" c="dimmed" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {companyLogo?.name}
                      </Text>
                    </Box>
                  </Box>
                )}
                <TextInput
                  label="Phone Number"
                  placeholder="Company Phone Number"
                  value={phoneNumber}
                  onChange={(e) => handlePhoneNumberChange(e.target.value)}
                  mb="md"
                  rightSection={
                    phoneNumber ? (
                      <CloseButton
                        aria-label="Clear phone number"
                        onClick={() => handlePhoneNumberChange("")}
                      />
                    ) : null
                  }
                />
              </>
            )}

            <Divider my="lg" />
            <Text size="md" fw={600} mb={15} style={{ color: "#16A34A", textAlign: "center" }}>
              Admin Account Information
            </Text>

            <TextInput
              label="Username"
              placeholder="admin_username"
              value={username}
              onChange={(e) => handleUsernameChange(e.target.value)}
              error={errors.username}
              required
              mb="md"
              rightSection={
                username ? (
                  <CloseButton
                    aria-label="Clear username"
                    onClick={() => handleUsernameChange("")}
                  />
                ) : null
              }
            />

            <TextInput
              label="Email Address"
              placeholder="admin@company.com"
              type="email"
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              error={errors.email}
              required
              mb="md"
              rightSection={
                email ? (
                  <CloseButton
                    aria-label="Clear email"
                    onClick={() => handleEmailChange("")}
                  />
                ) : null
              }
            />

            <TextInput
              label="Password"
              placeholder="Create secure password"
              type={passwordVisible ? "text" : "password"}
              value={password}
              onChange={(e) => handlePasswordChange(e.target.value)}
              error={errors.password}
              required
              mb="md"
              rightSection={
                password ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "4px", paddingRight: "4px" }}>
                    <button
                      type="button"
                      onClick={() => setPasswordVisible(!passwordVisible)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: "4px",
                        cursor: "pointer",
                        color: "#94A3B8",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "4px",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#F1F5F9")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    >
                      {passwordVisible ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                    <CloseButton
                      aria-label="Clear password"
                      onClick={() => handlePasswordChange("")}
                    />
                  </div>
                ) : null
              }
              rightSectionWidth={password ? 64 : 0}
            />

            <TextInput
              label="Confirm Password"
              placeholder="Verify password"
              type={confirmPasswordVisible ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => handleConfirmPasswordChange(e.target.value)}
              error={errors.confirmPassword}
              required
              mb="lg"
              rightSection={
                confirmPassword ? (
                  <div style={{ display: "flex", alignItems: "center", gap: "4px", paddingRight: "4px" }}>
                    <button
                      type="button"
                      onClick={() => setConfirmPasswordVisible(!confirmPasswordVisible)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: "4px",
                        cursor: "pointer",
                        color: "#94A3B8",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "4px",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#F1F5F9")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    >
                      {confirmPasswordVisible ? <EyeOffIcon /> : <EyeIcon />}
                    </button>
                    <CloseButton
                      aria-label="Clear confirm password"
                      onClick={() => handleConfirmPasswordChange("")}
                    />
                  </div>
                ) : null
              }
              rightSectionWidth={confirmPassword ? 64 : 0}
            />

            <Button
              type="submit"
              fullWidth
              mt="xl"
              loading={loading}
              style={{
                backgroundColor: "#16A34A",
                transition: "background-color 0.2s ease",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#15803D")}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#16A34A")}
            >
              Register Admin Profile
            </Button>
          </form>
        </Paper>
      </Container>
    </Box>
  );
}
