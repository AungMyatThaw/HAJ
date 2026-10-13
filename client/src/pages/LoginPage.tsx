import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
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
  CloseButton,
  PinInput,
  Alert,
} from "@mantine/core";

import { setCurrentAdmin } from "../utils/auth";
import { loginAdmin, forgotPassword, verifyOtp, resetPassword } from "../services/authService";
import { isChiefAdminUser } from "../utils/adminCheck";
import { getCompanyById, isCompanyProfileComplete } from "../services/companyService";
import { IconEye, IconEyeOff, IconMail, IconCheck } from "@tabler/icons-react";


type ForgotStep = "email" | "otp" | "reset";

interface FormErrors {
  username?: string | null;
  password?: string | null;
  email?: string | null;
  otp?: string | null;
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

  // Forgot password modal state
  const [forgotOpened, setForgotOpened] = useState(false);
  const [forgotStep, setForgotStep] = useState<ForgotStep>("email");

  // Step 1 – email
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotErrors, setForgotErrors] = useState<FormErrors>({});

  // Step 2 – OTP
  const [otpValue, setOtpValue] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpErrors, setOtpErrors] = useState<FormErrors>({});
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState(false);

  // Step 3 – reset password
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetErrors, setResetErrors] = useState<FormErrors>({});

  // Password visibility states
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [confirmNewPasswordVisible, setConfirmNewPasswordVisible] = useState(false);

  const resetAll = () => {
    setForgotOpened(false);
    setForgotStep("email");
    setForgotEmail("");
    setOtpValue("");
    setNewPassword("");
    setConfirmNewPassword("");
    setForgotErrors({});
    setOtpErrors({});
    setResetErrors({});
    setResetSuccess(false);
    setResendSuccess(false);
    setPasswordVisible(false);
    setNewPasswordVisible(false);
    setConfirmNewPasswordVisible(false);
  };

  // ── LOGIN ──────────────────────────────────────────────
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);

    const trimmedUsername = username.trim();
    const trimmedPassword = password.trim();

    const clientErrors: FormErrors = {};
    if (!trimmedUsername) clientErrors.username = "Username or email is required.";
    if (!trimmedPassword) clientErrors.password = "Password is required.";

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setLoading(false);
      return;
    }

    try {
      const response = await loginAdmin(trimmedUsername, trimmedPassword);
      if (response.admin) {
        setCurrentAdmin(response.admin);
        if (isChiefAdminUser(response.admin)) {
          const companyId = response.admin.companyId;
          if (!companyId || companyId <= 0) {
            navigate("/admin/company/new");
            return;
          }
          try {
            const company = await getCompanyById(companyId);
            if (isCompanyProfileComplete(company)) {
              navigate("/dashboard");
            } else {
              navigate("/admin/company/new");
            }
          } catch {
            navigate("/admin/company/new");
          }
          return;
        }
      }
      navigate("/dashboard");
    } catch (err: any) {
      const msg = err.message || "";
      if (msg.toLowerCase().includes("username") || msg.toLowerCase().includes("email") || msg.toLowerCase().includes("account")) {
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

  // ── STEP 1: Send OTP ──────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErrors({});
    setForgotLoading(true);

    const trimmedEmail = forgotEmail.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!trimmedEmail) {
      setForgotErrors({ email: "Email address is required." });
      setForgotLoading(false);
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      setForgotErrors({ email: "Please enter a valid email address." });
      setForgotLoading(false);
      return;
    }

    try {
      await forgotPassword(trimmedEmail);
      setOtpValue("");
      setOtpErrors({});
      setResendSuccess(false);
      setForgotStep("otp");
    } catch (err: any) {
      setForgotErrors({ email: err.message || "Email address not found." });
    } finally {
      setForgotLoading(false);
    }
  };

  // ── STEP 1 (resend): Resend OTP ───────────────────────
  const handleResendOtp = async () => {
    setResendLoading(true);
    setResendSuccess(false);
    setOtpErrors({});
    try {
      await forgotPassword(forgotEmail.trim());
      setOtpValue("");
      setResendSuccess(true);
    } catch (err: any) {
      setOtpErrors({ general: err.message || "Failed to resend OTP." });
    } finally {
      setResendLoading(false);
    }
  };

  // ── STEP 2: Verify OTP ────────────────────────────────
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpErrors({});

    if (!otpValue || otpValue.length < 6) {
      setOtpErrors({ otp: "Please enter the 6-digit OTP code." });
      return;
    }

    setOtpLoading(true);
    try {
      await verifyOtp(forgotEmail.trim(), otpValue);
      setNewPassword("");
      setConfirmNewPassword("");
      setResetErrors({});
      setResetSuccess(false);
      setForgotStep("reset");
    } catch (err: any) {
      setOtpErrors({ otp: err.message || "Invalid OTP code." });
    } finally {
      setOtpLoading(false);
    }
  };

  // ── STEP 3: Reset Password ────────────────────────────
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

    const clientErrors: FormErrors = {};
    if (!newPassword) {
      clientErrors.password = "New password is required.";
    } else if (newPassword.length < 8) {
      clientErrors.password = "Password must be at least 8 characters long.";
    }
    if (!confirmNewPassword) {
      clientErrors.confirmPassword = "Confirm new password is required.";
    } else if (newPassword !== confirmNewPassword) {
      clientErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(clientErrors).length > 0) {
      setResetErrors(clientErrors);
      return;
    }

    setResetLoading(true);
    try {
      await resetPassword(forgotEmail.trim(), newPassword);
      setResetSuccess(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reset password.";
      setResetErrors({ general: msg });
    } finally {
      setResetLoading(false);
    }
  };

  // ── Modal title per step ──────────────────────────────
  const modalTitle =
    forgotStep === "email"
      ? "Forgot Password"
      : forgotStep === "otp"
        ? "Enter OTP Code"
        : "Reset Password";

  return (
    <Box style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Section – Primary color header */}
      <Box
        style={{
          backgroundColor: "var(--color-primary-base)",
          padding: "60px 20px 40px",
          textAlign: "center",
        }}
      >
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
        <Text size="sm" ta="center" mt={5} style={{ color: "rgba(255,255,255,0.8)" }}>
          Job Portal Administration Console
        </Text>
      </Box>

      {/* Bottom Section – Form */}
      <Box
        style={{
          backgroundColor: "var(--color-bg-page)",
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "40px 20px 60px",
        }}
      >
        <Container size={420} style={{ width: "100%" }}>
          <Paper
            withBorder
            shadow="sm"
            radius="md"
            className="card-paper"
            mt={0}
          >
            {errors.general && (
              <Alert color="red" title="Login Failed" mb={20} radius="md">
                {errors.general}
              </Alert>
            )}

            <form onSubmit={handleLoginSubmit} noValidate>
              <TextInput
                label="Username or Email"
                placeholder="Enter your username or email"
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
                        {passwordVisible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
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
                    resetAll();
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
                className="btn-primary"
              >
                Sign In
              </Button>

              <Text size="sm" ta="center" mt="xl">
                <Link
                  to="/register"
                  style={{
                    color: "var(--color-primary-base)",
                    fontWeight: 600,
                    textDecoration: "underline",
                    textUnderlineOffset: "3px",
                  }}
                >
                  Request New Admin Registration
                </Link>
              </Text>

            </form>
          </Paper>
        </Container>
      </Box>

      {/* Forgot Password Modal (multi-step) */}
      <Modal
        opened={forgotOpened}
        onClose={resetAll}
        title={modalTitle}
        centered
        radius="md"
        closeOnClickOutside={forgotStep !== "otp" && forgotStep !== "reset"}
      >
        <Box p={5}>

          {/* ── STEP 1: Email Entry ── */}
          {forgotStep === "email" && (
            <>
              <Text size="sm" c="dimmed" mb={20}>
                Enter the email address associated with your admin account. We'll send a 6-digit OTP code.
              </Text>

              {forgotErrors.general && (
                <Alert color="red" title="Error" mb={15} radius="md">
                  {forgotErrors.general}
                </Alert>
              )}

              <form onSubmit={handleSendOtp} noValidate>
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
                  <Button className="btn-modal-cancel" radius="md" onClick={resetAll}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="btn-modal-confirm"
                    radius="md"
                    loading={forgotLoading}
                  >
                    Send OTP
                  </Button>
                </Group>
              </form>
            </>
          )}

          {/* ── STEP 2: OTP Verification ── */}
          {forgotStep === "otp" && (
            <>
              <Box style={{ textAlign: "center", marginBottom: 20 }}>
                <IconMail size={48} color="#16A34A" stroke={1.5} style={{ display: "block", margin: "0 auto 12px" }} />
                <Text fw={600} size="sm" mb={6}>
                  Check your email inbox
                </Text>
                <Text size="sm" c="dimmed">
                  We sent a 6-digit OTP code to{" "}
                  <Text component="span" fw={600} c="green.7">
                    {forgotEmail}
                  </Text>
                </Text>

              </Box>

              {otpErrors.general && (
                <Alert color="red" title="Error" mb={15} radius="md">
                  {otpErrors.general}
                </Alert>
              )}
              {resendSuccess && (
                <Alert color="green" title="OTP Resent" mb={15} radius="md">
                  A new OTP has been sent to your email.
                </Alert>
              )}

              <form onSubmit={handleVerifyOtp} noValidate>
                <Box style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <Text size="sm" fw={500} mb={8} style={{ alignSelf: "flex-start" }}>
                    OTP Code
                  </Text>
                  <PinInput
                    length={6}
                    type="number"
                    value={otpValue}
                    onChange={(val) => {
                      setOtpValue(val);
                      if (otpErrors.otp) setOtpErrors({ ...otpErrors, otp: null });
                    }}
                    size="lg"
                    gap="sm"
                    aria-label="OTP Code"
                    placeholder="○"
                    style={{ marginBottom: 4 }}
                  />
                  {otpErrors.otp && (
                    <Text size="xs" c="red" mt={6} style={{ alignSelf: "flex-start" }}>
                      {otpErrors.otp}
                    </Text>
                  )}
                </Box>

                <Group mt="xl" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <Anchor
                    component="button"
                    type="button"
                    size="sm"
                    c="dimmed"
                    onClick={handleResendOtp}
                    disabled={resendLoading}
                  >
                    {resendLoading ? "Sending..." : "Resend OTP"}
                  </Anchor>
                  <Group gap="sm">
                    <Button className="btn-modal-cancel" radius="md" onClick={() => setForgotStep("email")}>
                      Back
                    </Button>
                    <Button
                      type="submit"
                      className="btn-modal-confirm"
                      radius="md"
                      loading={otpLoading}
                      disabled={otpValue.length < 6}
                    >
                      Verify OTP
                    </Button>
                  </Group>
                </Group>
              </form>
            </>
          )}

          {/* ── STEP 3: Reset Password ── */}
          {forgotStep === "reset" && (
            <>
              {resetSuccess ? (
                <Box style={{ textAlign: "center", padding: "8px 0 16px" }}>
                  {/* Green circle checkmark */}
                  <Box
                    style={{
                      width: 80,
                      height: 80,
                      borderRadius: "50%",
                      border: "3px solid #16A34A",
                      backgroundColor: "#F0FDF4",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      margin: "0 auto 20px",
                    }}
                  >
                    <IconCheck size={36} color="#16A34A" stroke={2.5} />
                  </Box>

                  <Text fw={700} size="lg" c="#15803D" mb={8}>
                    Password Reset Successful!
                  </Text>
                  <Text size="sm" c="dimmed" mb={24}>
                    Your password has been updated successfully. You can now sign in with the new password.
                  </Text>

                  <Button
                    onClick={resetAll}
                    fullWidth
                    size="md"
                    className="btn-modal-confirm"
                    radius="md"
                  >
                    Go to Login
                  </Button>
                </Box>
              ) : (
                <>
                  <Text size="sm" c="dimmed" mb={20}>
                    Create a new password for{" "}
                    <Text component="span" fw={600} c="green.7">
                      {forgotEmail}
                    </Text>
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
                              {newPasswordVisible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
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
                              {confirmNewPasswordVisible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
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
                      <Button className="btn-modal-cancel" radius="md" onClick={resetAll}>
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        className="btn-modal-confirm"
                        radius="md"
                        loading={resetLoading}
                      >
                        Reset Password
                      </Button>
                    </Group>
                  </form>
                </>
              )}
            </>
          )}
        </Box>
      </Modal>
    </Box>
  );
}