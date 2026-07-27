import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Container,
  Paper,
  Title,
  Text,
  TextInput,
  Button,
  Group,
  Anchor,
  Modal,
  Box,
  Alert,
  CloseButton,
} from "@mantine/core";
import { loginAdmin, forgotPassword, resetPassword } from "../services/authService";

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

interface FormErrors {
  username?: string | null;
  password?: string | null;
  email?: string | null;
  confirmPassword?: string | null;
  general?: string | null;
}

export default function LoginPage() {
  const navigate = useNavigate();

  // Login states
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  // Forgot password states
  const [forgotOpened, setForgotOpened] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotErrors, setForgotErrors] = useState<FormErrors>({});

  // Reset password states
  const [resetOpened, setResetOpened] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetErrors, setResetErrors] = useState<FormErrors>({});

  // Password visibility states
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [confirmNewPasswordVisible, setConfirmNewPasswordVisible] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);

    const trimmedUsername = username.trim();
    const trimmedPassword = password.trim();

    const clientErrors: FormErrors = {};
    if (!trimmedUsername) {
      clientErrors.username = "Username is required.";
    }
    if (!trimmedPassword) {
      clientErrors.password = "Password is required.";
    }

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setLoading(false);
      return;
    }

    try {
      const response = await loginAdmin(trimmedUsername, trimmedPassword);
      if (response.admin) {
        sessionStorage.setItem("adminUser", JSON.stringify(response.admin));
      }
      navigate("/dashboard");
    } catch (err: any) {
      const msg = err.message || "";
      if (msg.toLowerCase().includes("username")) {
        setErrors({ username: msg });
      } else if (msg.toLowerCase().includes("password")) {
        setErrors({ password: msg });
      } else {
        setErrors({ general: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErrors({});
    setForgotLoading(true);

    const trimmedEmail = forgotEmail.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail) {
      setForgotErrors({ email: "Email address is required." });
      setForgotLoading(false);
      return;
    } else if (!emailRegex.test(trimmedEmail)) {
      setForgotErrors({ email: "Please enter a valid email address." });
      setForgotLoading(false);
      return;
    }

    try {
      const response = await forgotPassword(trimmedEmail);
      setVerifiedEmail(response.email || trimmedEmail);
      setForgotOpened(false);
      setResetOpened(true);
      setNewPassword("");
      setConfirmNewPassword("");
      setResetErrors({});
      setResetSuccess(false);
    } catch (err: any) {
      setForgotErrors({ email: err.message || "Email address not found." });
    } finally {
      setForgotLoading(false);
    }
  };

  const handleNewPasswordChange = (val: string) => {
    setNewPassword(val);
    if (!val) {
      setResetErrors((prev) => ({ ...prev, password: null }));
    } else if (val.length < 8) {
      setResetErrors((prev) => ({
        ...prev,
        password: "Password must be at least 8 characters long.",
      }));
    } else {
      setResetErrors((prev) => ({ ...prev, password: null }));
    }

    if (confirmNewPassword) {
      if (val !== confirmNewPassword) {
        setResetErrors((prev) => ({
          ...prev,
          confirmPassword: "Passwords do not match.",
        }));
      } else {
        setResetErrors((prev) => ({ ...prev, confirmPassword: null }));
      }
    }
  };

  const handleConfirmNewPasswordChange = (val: string) => {
    setConfirmNewPassword(val);
    if (!val) {
      setResetErrors((prev) => ({ ...prev, confirmPassword: null }));
    } else if (val !== newPassword) {
      setResetErrors((prev) => ({
        ...prev,
        confirmPassword: "Passwords do not match.",
      }));
    } else {
      setResetErrors((prev) => ({ ...prev, confirmPassword: null }));
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErrors({});

    const trimmedPassword = newPassword;
    const trimmedConfirmPassword = confirmNewPassword;

    const clientErrors: FormErrors = {};
    if (!trimmedPassword) {
      clientErrors.password = "New password is required.";
    } else if (trimmedPassword.length < 8) {
      clientErrors.password = "Password must be at least 8 characters long.";
    }
    if (!trimmedConfirmPassword) {
      clientErrors.confirmPassword = "Confirm new password is required.";
    } else if (trimmedPassword !== trimmedConfirmPassword) {
      clientErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(clientErrors).length > 0) {
      setResetErrors(clientErrors);
      return;
    }

    setResetLoading(true);
    try {
      await resetPassword(verifiedEmail, trimmedPassword);
      setResetSuccess(true);
    } catch (err: any) {
      setResetErrors({ general: err.message || "Failed to reset password." });
    } finally {
      setResetLoading(false);
    }
  };

  const resetForgotAndResetStates = () => {
    setForgotOpened(false);
    setResetOpened(false);
    setForgotEmail("");
    setVerifiedEmail("");
    setNewPassword("");
    setConfirmNewPassword("");
    setForgotErrors({});
    setResetErrors({});
    setResetSuccess(false);
    setPasswordVisible(false);
    setNewPasswordVisible(false);
    setConfirmNewPasswordVisible(false);
  };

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
          width: "300px",
          height: "300px",
          borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.15)",
          filter: "blur(50px)",
          top: "-50px",
          left: "-50px",
          pointerEvents: "none",
        }}
      />
      <Box
        style={{
          position: "absolute",
          width: "400px",
          height: "400px",
          borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.1)",
          filter: "blur(60px)",
          bottom: "-100px",
          right: "-100px",
          pointerEvents: "none",
        }}
      />

      <Container size={420} my={40} style={{ position: "relative", zIndex: 1 }}>
        <Title
          ta="center"
          style={{
            fontFamily: "Greycliff CF, sans-serif",
            fontWeight: 900,
            color: "#FFFFFF",
          }}
        >
          Welcome Back, Admin!
        </Title>
        <Text size="sm" ta="center" mt={5} style={{ color: "#DCFCE7" }}>
          Job Portal Administration Console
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
            <Alert color="red" title="Login Failed" mb={20} radius="md">
              {errors.general}
            </Alert>
          )}

          <form onSubmit={handleLoginSubmit} noValidate>
            <TextInput
              label="Username"
              placeholder="Your admin username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (errors.username) {
                  setErrors({ ...errors, username: null });
                }
              }}
              error={errors.username}
              required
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
              label="Password"
              placeholder="Your password"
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
              mt="md"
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
            <Group justify="space-between" mt="lg" style={{ display: "flex", justifyContent: "flex-end" }}>
              <Anchor
                component="button"
                type="button"
                color="blue"
                size="sm"
                onClick={() => {
                  resetForgotAndResetStates();
                  setForgotOpened(true);
                }}
              >
                Forgot password?
              </Anchor>
            </Group>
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
              Sign In
            </Button>
          </form>
        </Paper>
      </Container>

      {/* Forgot Password Modal */}
      <Modal
        opened={forgotOpened}
        onClose={resetForgotAndResetStates}
        title="Forgot Password"
        centered
        radius="md"
      >
        <Box p={5}>
          <Text size="sm" c="dimmed" mb={20}>
            Enter the email address associated with your admin account.
          </Text>

          {forgotErrors.general && (
            <Alert color="red" title="Error" mb={15} radius="md">
              {forgotErrors.general}
            </Alert>
          )}

          <form onSubmit={handleForgotSubmit} noValidate>
            <TextInput
              label="Email Address"
              placeholder="admin@company.com"
              type="email"
              value={forgotEmail}
              onChange={(e) => {
                setForgotEmail(e.target.value);
                if (forgotErrors.email) {
                  setForgotErrors({ ...forgotErrors, email: null });
                }
              }}
              error={forgotErrors.email}
              required
              rightSection={
                forgotEmail ? (
                  <CloseButton
                    aria-label="Clear email"
                    onClick={() => {
                      setForgotEmail("");
                      if (forgotErrors.email) {
                        setForgotErrors({ ...forgotErrors, email: null });
                      }
                    }}
                  />
                ) : null
              }
            />
            <Group mt="xl" style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button variant="default" onClick={resetForgotAndResetStates}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={forgotLoading}
                style={{ backgroundColor: "#2563EB" }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#1D4ED8")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#2563EB")}
              >
                Next
              </Button>
            </Group>
          </form>
        </Box>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        opened={resetOpened}
        onClose={resetForgotAndResetStates}
        title="Reset Password"
        centered
        radius="md"
        closeOnClickOutside={false}
      >
        <Box p={5}>
          {resetSuccess ? (
            <Box style={{ textAlign: "center" }}>
              <Alert color="green" title="Success" mb={20} radius="md">
                Password has been reset successfully. You can now use your new password to sign in.
              </Alert>
              <Button
                onClick={resetForgotAndResetStates}
                fullWidth
                style={{ backgroundColor: "#16A34A" }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#15803D")}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#16A34A")}
              >
                Return to Login Page
              </Button>
            </Box>
          ) : (
            <>
              <Text size="sm" c="dimmed" mb={20}>
                Please enter a new password for your account (<strong>{verifiedEmail}</strong>).
              </Text>

              {resetErrors.general && (
                <Alert color="red" title="Error" mb={15} radius="md">
                  {resetErrors.general}
                </Alert>
              )}

              <form onSubmit={handleResetSubmit} noValidate>
                <TextInput
                  label="New Password"
                  placeholder="Enter new password"
                  type={newPasswordVisible ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => handleNewPasswordChange(e.target.value)}
                  error={resetErrors.password}
                  required
                  mb="md"
                  rightSection={
                    newPassword ? (
                      <div style={{ display: "flex", alignItems: "center", gap: "4px", paddingRight: "4px" }}>
                        <button
                          type="button"
                          onClick={() => setNewPasswordVisible(!newPasswordVisible)}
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
                          {newPasswordVisible ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                        <CloseButton
                          aria-label="Clear new password"
                          onClick={() => handleNewPasswordChange("")}
                        />
                      </div>
                    ) : null
                  }
                  rightSectionWidth={newPassword ? 64 : 0}
                />

                <TextInput
                  label="Confirm New Password"
                  placeholder="Verify new password"
                  type={confirmNewPasswordVisible ? "text" : "password"}
                  value={confirmNewPassword}
                  onChange={(e) => handleConfirmNewPasswordChange(e.target.value)}
                  error={resetErrors.confirmPassword}
                  required
                  mb="xl"
                  rightSection={
                    confirmNewPassword ? (
                      <div style={{ display: "flex", alignItems: "center", gap: "4px", paddingRight: "4px" }}>
                        <button
                          type="button"
                          onClick={() => setConfirmNewPasswordVisible(!confirmNewPasswordVisible)}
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
                          {confirmNewPasswordVisible ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                        <CloseButton
                          aria-label="Clear confirm password"
                          onClick={() => handleConfirmNewPasswordChange("")}
                        />
                      </div>
                    ) : null
                  }
                  rightSectionWidth={confirmNewPassword ? 64 : 0}
                />

                <Group style={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button variant="default" onClick={resetForgotAndResetStates}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    loading={resetLoading}
                    style={{ backgroundColor: "#16A34A" }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#15803D")}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#16A34A")}
                  >
                    Reset Password
                  </Button>
                </Group>
              </form>
            </>
          )}
        </Box>
      </Modal>
    </Box>
  );
}
