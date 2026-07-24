import React, { useState, useEffect } from "react";
import {
  Container,
  Paper,
  Title,
  Text,
  TextInput,
  Button,
  Select,
  SegmentedControl,
  Box,
  Alert,
  Divider,
  CloseButton,
  FileInput,
} from "@mantine/core";
import { getCompanies, registerAdmin, type Company } from "../services/authService";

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
  const [fetchingCompanies, setFetchingCompanies] = useState(false);

  // Input states
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>("");
  const [companyName, setCompanyName] = useState("");
  const [companyLogo, setCompanyLogo] = useState<File | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // UI state
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [success, setSuccess] = useState(false);

  // Password visibility states
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);

  const loadCompanies = async () => {
    setFetchingCompanies(true);
    try {
      const data = await getCompanies();
      setCompanies(data);
    } catch (err) {
      console.error("Failed to load companies:", err);
    } finally {
      setFetchingCompanies(false);
    }
  };

  // Fetch companies for select input
  useEffect(() => {
    loadCompanies();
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

    if (companyType === "new" && !companyName.trim()) {
      clientErrors.companyName = "Please enter a company name.";
    }

    if (!username.trim()) {
      clientErrors.username = "Username is required.";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      clientErrors.email = "Email address is required.";
    } else if (!emailRegex.test(email.trim())) {
      clientErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      clientErrors.password = "Password is required.";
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

      // Reload companies to update the dropdown list with the new company
      await loadCompanies();
    } catch (err: any) {
      const msg = err.message || "";
      if (msg.toLowerCase().includes("username is already taken")) {
        setErrors({ username: msg });
      } else if (msg.toLowerCase().includes("email is already registered")) {
        setErrors({ email: msg });
      } else if (msg.toLowerCase().includes("passwords do not match")) {
        setErrors({ confirmPassword: msg });
      } else if (msg.toLowerCase().includes("company name is required")) {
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
        padding: "20px",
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

      <Container size={500} my={40} style={{ position: "relative", zIndex: 1 }}>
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
            backgroundColor: "rgba(255, 255, 255, 0.8)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            border: "1px solid rgba(255, 255, 255, 0.4)",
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

            <SegmentedControl
              fullWidth
              mb={20}
              value={companyType}
              onChange={setCompanyType}
              data={[
                { label: "Select Existing Company", value: "existing" },
                { label: "Create New Company", value: "new" },
              ]}
              color="blue"
            />

            {companyType === "existing" ? (
              <Select
                label="Choose Company"
                placeholder={fetchingCompanies ? "Fetching companies..." : "Select existing company"}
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
              />
            ) : (
              <>
                <TextInput
                  label="Company Name"
                  placeholder="Acme Corp"
                  value={companyName}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    if (errors.companyName) {
                      setErrors({ ...errors, companyName: null });
                    }
                  }}
                  error={errors.companyName}
                  required
                  mb="md"
                  rightSection={
                    companyName ? (
                      <CloseButton
                        aria-label="Clear company name"
                        onClick={() => {
                          setCompanyName("");
                          if (errors.companyName) {
                            setErrors({ ...errors, companyName: null });
                          }
                        }}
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
                  mb="md"
                  clearable
                />
                <TextInput
                  label="Phone Number"
                  placeholder="+1 (555) 019-2834"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  mb="md"
                  rightSection={
                    phoneNumber ? (
                      <CloseButton
                        aria-label="Clear phone number"
                        onClick={() => setPhoneNumber("")}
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
              onChange={(e) => {
                setUsername(e.target.value);
                if (errors.username) {
                  setErrors({ ...errors, username: null });
                }
              }}
              error={errors.username}
              required
              mb="md"
              rightSection={
                username ? (
                  <CloseButton
                    aria-label="Clear username"
                    onClick={() => {
                      setUsername("");
                      if (errors.username) {
                        setErrors({ ...errors, username: null });
                      }
                    }}
                  />
                ) : null
              }
            />

            <TextInput
              label="Email Address"
              placeholder="admin@company.com"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) {
                  setErrors({ ...errors, email: null });
                }
              }}
              error={errors.email}
              required
              mb="md"
              rightSection={
                email ? (
                  <CloseButton
                    aria-label="Clear email"
                    onClick={() => {
                      setEmail("");
                      if (errors.email) {
                        setErrors({ ...errors, email: null });
                      }
                    }}
                  />
                ) : null
              }
            />

            <TextInput
              label="Password"
              placeholder="Create secure password"
              type={passwordVisible ? "text" : "password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) {
                  setErrors({ ...errors, password: null });
                }
              }}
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
                      onClick={() => {
                        setPassword("");
                        if (errors.password) {
                          setErrors({ ...errors, password: null });
                        }
                      }}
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
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (errors.confirmPassword) {
                  setErrors({ ...errors, confirmPassword: null });
                }
              }}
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
                      onClick={() => {
                        setConfirmPassword("");
                        if (errors.confirmPassword) {
                          setErrors({ ...errors, confirmPassword: null });
                        }
                      }}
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
