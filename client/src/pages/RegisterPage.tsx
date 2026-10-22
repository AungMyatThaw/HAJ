import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useSearchParams, Link, Navigate } from "react-router-dom";
import {
  TextInput,
  Button,
  Paper,
  Title,
  Text,
  Container,
  Group,
  Stack,
  Alert,
  Badge,
  Box,
  CloseButton,
  Divider,
  Modal,
} from "@mantine/core";
import {
  IconCheck,
  IconAlertCircle,
  IconArrowRight,
  IconShieldCheck,
  IconLock,
  IconUser,
  IconEye,
  IconEyeOff,
} from "@tabler/icons-react";
import {
  registerAdmin,
  getAdmins,
  saveRegisterSessionApi,
  getRegisterSessionApi,
  deleteRegisterSessionApi,
  verifyOtp,
  createChiefRegistration,
  AdminUser,
} from "../services/authService";

interface RegisterFormErrors {
  email?: string | null;
  packageLevel?: string | null;
  otpCode?: string | null;
  username?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
  general?: string | null;
}

const REGISTER_STORAGE_KEY = "jkt_register_progress";

interface RegisterProgress {
  step: 1 | 2; // For Chief Admin: 1 = OTP, 2 = Profile
  email: string;
  packageLevel?: number;
  otpVerified: boolean;
  otpSuccessMsg: string | null;
  sid?: string;
}

function loadRegisterProgress(): RegisterProgress | null {
  try {
    const raw = localStorage.getItem(REGISTER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RegisterProgress;
  } catch {
    return null;
  }
}

function saveRegisterProgressLocal(progress: RegisterProgress) {
  try {
    localStorage.setItem(REGISTER_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

function clearRegisterProgressLocal() {
  try {
    localStorage.removeItem(REGISTER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL Session parameter
  const sidFromUrl = searchParams.get("sid");
  const isChiefAdminFlow = Boolean(sidFromUrl);

  // Data for validation
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  // Chief Admin Flow State
  // Step 1: OTP Verification, Step 2: Profile Details Setup
  const [chiefStep, setChiefStep] = useState<1 | 2>(1);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [chiefEmail, setChiefEmail] = useState("");
  const [chiefPackageLevel, setChiefPackageLevel] = useState<number>(30);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSuccessMsg, setOtpSuccessMsg] = useState<string | null>(null);
  const [otpFailedAttempts, setOtpFailedAttempts] = useState(0);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);

  // Profile Credentials (Step 2)
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);

  // General UI states
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [success, setSuccess] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // Ref to prevent duplicate session saves
  const savingRef = useRef(false);

  // Load existing admins for validation
  const loadAdmins = async () => {
    try {
      const data = await getAdmins();
      setAdmins(data);
    } catch (err) {
      console.error("Failed to load admins:", err);
    }
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  // ─── Restore Chief Admin session when ?sid= is present ───────────────────────
  useEffect(() => {
    if (!sidFromUrl) return;

    const restoreSession = async () => {
      try {
        const session = await getRegisterSessionApi(sidFromUrl);
        setSessionId(session.sid);
        setChiefEmail(session.email);
        setChiefPackageLevel(session.packageLevel || 30);
        setOtpVerified(session.otpVerified);
        setOtpSuccessMsg(session.otpSuccessMsg || null);

        // Step 2 = Profile Setup (if otpVerified or step >= 2), Step 1 = OTP Verification
        const mappedStep = session.otpVerified || session.step >= 2 ? 2 : 1;
        setChiefStep(mappedStep);

        saveRegisterProgressLocal({
          step: mappedStep,
          email: session.email,
          packageLevel: session.packageLevel || 30,
          otpVerified: session.otpVerified,
          otpSuccessMsg: session.otpSuccessMsg || null,
          sid: session.sid,
        });
      } catch (err: any) {
        console.warn("URL session verification failed:", err.message);
        clearRegisterProgressLocal();
        setSessionId(null);
        setSearchParams({}, { replace: true });
        setErrors({
          general:
            err.message ||
            "This registration link is invalid or expired. Please contact your system administrator.",
        });
      }
    };

    restoreSession();
  }, [sidFromUrl, setSearchParams]);

  // ─── Persist Chief Admin session to server ──────────────────────────────────
  const persistSession = useCallback(
    async (
      newChiefStep: 1 | 2,
      newEmail: string,
      newOtpVerified: boolean,
      newOtpSuccessMsg: string | null,
      currentSid: string | null
    ) => {
      if (!currentSid || savingRef.current) return;

      savingRef.current = true;
      try {
        const backendStep = (newChiefStep === 2 ? 2 : 1) as 1 | 2;
        await saveRegisterSessionApi({
          sid: currentSid,
          step: backendStep,
          email: newEmail,
          packageLevel: chiefPackageLevel,
          otpVerified: newOtpVerified,
        });

        saveRegisterProgressLocal({
          step: newChiefStep,
          email: newEmail,
          packageLevel: chiefPackageLevel,
          otpVerified: newOtpVerified,
          otpSuccessMsg: newOtpSuccessMsg,
          sid: currentSid,
        });
      } catch (err) {
        console.warn("Failed to persist session:", err);
      } finally {
        savingRef.current = false;
      }
    },
    [chiefPackageLevel]
  );

  // Clear session
  const clearSession = useCallback(
    async (sid: string | null) => {
      clearRegisterProgressLocal();
      if (sid) {
        try {
          await deleteRegisterSessionApi(sid);
        } catch {
          // ignore
        }
      }
      setSessionId(null);
      setSearchParams({}, { replace: true });
    },
    [setSearchParams]
  );

  // ─── Chief Admin Step 1: Verify OTP ──────────────────────────────────────────
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    if (!otpCode.trim()) {
      setErrors((prev) => ({ ...prev, otpCode: "Please enter the 6-digit verification code." }));
      return;
    }

    setVerifyingOtp(true);
    try {
      await verifyOtp(chiefEmail.trim(), otpCode.trim());
      const msg = "Verification successful! Please configure your Chief Admin credentials.";
      setOtpVerified(true);
      setOtpSuccessMsg(msg);
      setChiefStep(2); // Advance to Chief Admin Step 2: Profile Details!
      await persistSession(2, chiefEmail.trim(), true, msg, sessionId);
    } catch (err: any) {
      if (err.sessionInvalidated) {
        // Force attempts to 3 so the "Request New OTP Code" box appears immediately below input
        setOtpFailedAttempts(3);
        setOtpCode("");
        setErrors({});
      } else {
        const newAttempts = otpFailedAttempts + 1;
        setOtpFailedAttempts(newAttempts);
        if (newAttempts >= 3) {
          setOtpCode("");
          setErrors({});
        } else {
          setErrors((prev) => ({
            ...prev,
            otpCode: err.message || "Invalid verification code. Please try again.",
          }));
        }
      }
    } finally {
      setVerifyingOtp(false);
    }
  };

  // ─── Resend OTP ────────────────────────────────────────────────────────────
  const handleResendOtp = async () => {
    if (!chiefEmail || !chiefPackageLevel) return;
    setResendingOtp(true);
    setResendSuccess(null);
    setErrors({});
    try {
      // createChiefRegistration regenerates the OTP and creates a fresh session (omits registration button in email)
      const res = await createChiefRegistration(chiefEmail.trim(), chiefPackageLevel, true);
      // Update session ID in state and in the URL so the new session is used
      setSessionId(res.sid);
      setSearchParams({ sid: res.sid }, { replace: true });
      setOtpCode("");
      setOtpFailedAttempts(0);
      setResendSuccess(
        "A new OTP code has been sent to " + chiefEmail + ". Please check your email."
      );
    } catch (err: any) {
      setErrors((prev) => ({
        ...prev,
        general: err.message || "Failed to resend OTP. Please try again.",
      }));
    } finally {
      setResendingOtp(false);
    }
  };

  const handleGoToLogin = () => {
    clearRegisterProgressLocal();
    setSearchParams({}, { replace: true });
    navigate("/login");
  };

  // ─── Chief Admin Step 2: Complete Registration ───────────────────────────────
  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSuccess(false);

    const clientErrors: RegisterFormErrors = {};

    if (!username.trim()) {
      clientErrors.username = "Username is required.";
    } else if (
      admins.some(
        (a) =>
          a.username?.toLowerCase().trim() === username.trim().toLowerCase() ||
          a.name?.toLowerCase().trim() === username.trim().toLowerCase()
      )
    ) {
      clientErrors.username = "Username is already taken. Please choose a different username.";
    }

    if (!password) {
      clientErrors.password = "Password is required.";
    } else if (password.length < 8) {
      clientErrors.password = "Password must be at least 8 characters long.";
    }

    if (!confirmPassword) {
      clientErrors.confirmPassword = "Confirm password is required.";
    } else if (password !== confirmPassword) {
      clientErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        companyType: "",
        username: username.trim(),
        email: chiefEmail.trim(),
        password,
        confirmPassword,
      };

      await registerAdmin(payload, null);
      if (sessionId) {
        try {
          await deleteRegisterSessionApi(sessionId);
        } catch {
          // ignore
        }
      }
      clearRegisterProgressLocal();
      setSuccess(true);
      setShowSuccessModal(true);
      await loadAdmins();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("username is already taken")) {
        setErrors({ username: msg });
      } else {
        setErrors({ general: msg || "Registration failed. Please try again." });
      }
    } finally {
      setLoading(false);
    }
  };

  // ===========================================================================
  // RENDER: CHIEF ADMIN ONBOARDING FLOW (?sid=...) OR SUCCESS STATE
  // ===========================================================================
  if (isChiefAdminFlow || success) {
    return (
      <Box style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        {/* Top Banner */}
        <Box
          style={{
            backgroundColor: "var(--color-primary-base, #16A34A)",
            padding: "45px 20px 30px",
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
            Chief Admin Registration
          </Title>
          <Text size="sm" ta="center" mt={5} style={{ color: "rgba(255,255,255,0.9)" }}>
            Complete your Chief Admin account setup ({chiefPackageLevel} Days Package)
          </Text>
        </Box>

        {/* Content Container */}
        <Box
          style={{
            backgroundColor: "var(--color-bg-page, #F8FAFC)",
            flex: 1,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            padding: "30px 20px 60px",
          }}
        >
          <Container size={580} style={{ width: "100%", maxWidth: "580px" }}>
            {/* 2-Step Stepper Header */}
            {!success && (
              <Paper withBorder p="md" radius="md" mb="lg" bg="#FFFFFF">
                <Group justify="space-between" align="center" style={{ flexWrap: "nowrap" }}>
                  {/* Step 1 Badge */}
                  <Group gap={8} style={{ flex: 1 }}>
                    <Badge
                      circle
                      size="lg"
                      color="green"
                      variant="filled"
                    >
                      {chiefStep > 1 || otpVerified ? <IconCheck size={14} /> : "1"}
                    </Badge>
                    <Box>
                      <Text size="xs" fw={700} c="green.8">
                        Step 1: OTP
                      </Text>
                      <Text size="xs" c="dimmed">
                        Verify Code
                      </Text>
                    </Box>
                  </Group>

                  <Text size="sm" fw={700} c="dimmed">
                    →
                  </Text>

                  {/* Step 2 Badge */}
                  <Group gap={8} style={{ flex: 1 }}>
                    <Badge
                      circle
                      size="lg"
                      color={chiefStep === 2 ? "green" : "gray"}
                      variant={chiefStep === 2 ? "filled" : "outline"}
                    >
                      2
                    </Badge>
                    <Box>
                      <Text size="xs" fw={700} c={chiefStep === 2 ? "green.8" : "gray"}>
                        Step 2: Profile
                      </Text>
                      <Text size="xs" c="dimmed">
                        Admin Credentials
                      </Text>
                    </Box>
                  </Group>
                </Group>
              </Paper>
            )}

            {/* Form Card */}
            <Paper withBorder shadow="sm" radius="md" p={30} bg="#FFFFFF">
              {errors.general && otpFailedAttempts < 3 && (
                <Alert
                  icon={<IconAlertCircle size={16} />}
                  color="red"
                  title="Notice"
                  mb={20}
                  radius="md"
                  withCloseButton
                  onClose={() => setErrors((prev) => ({ ...prev, general: null }))}
                >
                  {errors.general}
                </Alert>
              )}

              {/* ───────────────────────────────────────────────────────────── */}
              {/* CHIEF ADMIN STEP 1: Enter OTP Verification Code               */}
              {/* ───────────────────────────────────────────────────────────── */}
              {chiefStep === 1 && !success && (
                <form onSubmit={handleVerifyOtp} noValidate>
                  <Stack gap="md">
                    <Box style={{ textAlign: "center" }} mt={5}>
                      <IconShieldCheck size={48} color="#16A34A" style={{ marginBottom: "8px" }} />
                      <Title order={3} size="h4" c="#1E293B">
                        Step 1: Enter OTP Verification Code
                      </Title>
                      <Badge color="green" variant="light" mt={8}>
                        {chiefPackageLevel} Days Package Assigned
                      </Badge>
                    </Box>

                    <TextInput
                      label="6-Digit Verification Code"
                      placeholder="Enter 6-digit OTP code"
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value);
                        if (errors.otpCode) setErrors((prev) => ({ ...prev, otpCode: null }));
                        if (resendSuccess) setResendSuccess(null);
                      }}
                      error={errors.otpCode}
                      maxLength={6}
                      required
                      leftSection={<IconShieldCheck size={16} color="#94A3B8" />}
                      rightSection={
                        otpCode ? (
                          <CloseButton
                            aria-label="Clear verification code"
                            onClick={() => {
                              setOtpCode("");
                              if (errors.otpCode) setErrors((prev) => ({ ...prev, otpCode: null }));
                            }}
                          />
                        ) : null
                      }
                    />

                    {resendSuccess && (
                      <Alert
                        icon={<IconCheck size={16} />}
                        color="green"
                        radius="md"
                        withCloseButton
                        onClose={() => setResendSuccess(null)}
                      >
                        {resendSuccess}
                      </Alert>
                    )}

                    {otpFailedAttempts >= 3 && (
                      <Alert
                        icon={<IconAlertCircle size={16} />}
                        color="orange"
                        title="Notice"
                        radius="md"
                      >
                        <Text size="xs" mb={12}>
                          Too many incorrect OTP attempts (maximum 3 reached). Please click &quot;Request New OTP Code&quot; below to receive a new code.
                        </Text>
                        <Button
                          size="xs"
                          color="orange"
                          variant="filled"
                          loading={resendingOtp}
                          onClick={handleResendOtp}
                          leftSection={<IconShieldCheck size={14} />}
                        >
                          Request New OTP Code
                        </Button>
                      </Alert>
                    )}

                    <Button
                      type="submit"
                      fullWidth
                      loading={verifyingOtp}
                      disabled={otpFailedAttempts >= 3}
                      className="btn-primary"
                      size="md"
                      rightSection={<IconArrowRight size={16} />}
                    >
                      Verify Code &amp; Continue to Step 2
                    </Button>
                  </Stack>
                </form>
              )}

              {/* ───────────────────────────────────────────────────────────── */}
              {/* CHIEF ADMIN STEP 2: Profile & Credentials Setup              */}
              {/* ───────────────────────────────────────────────────────────── */}
              {chiefStep === 2 && !success && (
                <form onSubmit={handleSubmitProfile} noValidate>
                  <Stack gap="sm">
                    {/* Verified Email Banner */}
                    <Paper bg="#F0FDF4" p="xs" radius="md" style={{ border: "1px solid #BBF7D0" }} mb={5}>
                      <Group justify="space-between" align="center">
                        <Group gap="xs">
                          <IconCheck size={18} color="#16A34A" />
                          <Box>
                            <Text size="xs" fw={700} c="#15803D">
                              Step 2: Email Verified
                            </Text>
                            <Text size="xs" c="#166534">
                              {chiefEmail} ({chiefPackageLevel} Days Package)
                            </Text>
                          </Box>
                        </Group>
                      </Group>
                    </Paper>

                    <Divider my="xs" label="Chief Admin Credentials" labelPosition="center" />

                    <TextInput
                      label="Admin Username"
                      placeholder="e.g. chiefadmin_acme"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (errors.username) setErrors((prev) => ({ ...prev, username: null }));
                      }}
                      error={errors.username}
                      required
                      leftSection={<IconUser size={16} color="#94A3B8" />}
                      rightSection={
                        username ? (
                          <CloseButton aria-label="Clear username" onClick={() => setUsername("")} />
                        ) : null
                      }
                    />

                    <TextInput
                      label="Password"
                      placeholder="Minimum 8 characters"
                      type={passwordVisible ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errors.password) setErrors((prev) => ({ ...prev, password: null }));
                      }}
                      error={errors.password}
                      required
                      leftSection={<IconLock size={16} color="#94A3B8" />}
                      rightSection={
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
                            }}
                          >
                            {passwordVisible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                          </button>
                        </div>
                      }
                    />

                    <TextInput
                      label="Confirm Password"
                      placeholder="Re-enter password"
                      type={confirmPasswordVisible ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: null }));
                      }}
                      error={errors.confirmPassword}
                      required
                      leftSection={<IconLock size={16} color="#94A3B8" />}
                      rightSection={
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
                            }}
                          >
                            {confirmPasswordVisible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                          </button>
                        </div>
                      }
                    />

                    <Button
                      type="submit"
                      fullWidth
                      mt="md"
                      loading={loading}
                      className="btn-primary"
                      size="md"
                    >
                      Complete Chief Admin Registration
                    </Button>
                  </Stack>
                </form>
              )}

              {/* ───────────────────────────────────────────────────────────── */}
              {/* SUCCESS STATE                                                 */}
              {/* ───────────────────────────────────────────────────────────── */}
              {success && (
                <Stack gap="md" align="center" py={20}>
                  <Badge circle size="xl" color="green" variant="filled" style={{ width: 64, height: 64 }}>
                    <IconCheck size={38} />
                  </Badge>
                  <Title order={3} ta="center" c="#15803D">
                    Admin Account Created Successfully!
                  </Title>
                  <Text size="sm" c="dimmed" ta="center">
                    Chief Admin account has been created successfully.
                  </Text>
                  <Paper withBorder p="md" radius="md" bg="#FEFCE8" style={{ border: "1px solid #FEF08A" }}>
                    <Text size="xs" fw={700} c="#854D0E" ta="center">
                      📌 Next Step: Company Profile Setup
                    </Text>
                    <Text size="xs" c="#713F12" ta="center" mt={4}>
                      Please log in with your credentials and complete your company profile to activate your{" "}
                      <strong>{chiefPackageLevel} Days</strong> subscription package.
                    </Text>
                  </Paper>

                  <Button
                    fullWidth
                    mt="md"
                    className="btn-primary"
                    size="md"
                    onClick={handleGoToLogin}
                  >
                    Go to Login
                  </Button>
                </Stack>
              )}
            </Paper>
          </Container>
        </Box>

        {/* Success Modal */}
        <Modal
          opened={showSuccessModal}
          onClose={handleGoToLogin}
          centered
          radius="md"
          padding="xl"
          withCloseButton={false}
          closeOnClickOutside={false}
          title=""
        >
          <Stack align="center" gap="md" py="xs">
            <Badge circle size="xl" color="green" variant="filled" style={{ width: 64, height: 64 }}>
              <IconCheck size={38} />
            </Badge>

            <Title order={3} size="h3" ta="center" c="#16A34A" fw={800}>
              Admin Account Created Successfully!
            </Title>

            <Text size="sm" c="#475569" ta="center">
              Chief Admin account has been created successfully.
            </Text>

            <Paper withBorder p="md" radius="md" bg="#FEFCE8" style={{ border: "1px solid #FEF08A", width: "100%" }}>
              <Text size="xs" fw={700} c="#854D0E" ta="center">
                📌 Next Step: Company Profile Setup
              </Text>
              <Text size="xs" c="#713F12" ta="center" mt={4}>
                Please log in with your credentials and complete your company profile to activate your subscription package.
              </Text>
            </Paper>

            <Button
              fullWidth
              mt="md"
              className="btn-primary"
              size="md"
              onClick={handleGoToLogin}
            >
              Go to Login
            </Button>
          </Stack>
        </Modal>
      </Box>
    );
  }

  // Private registration link: redirect to /login if opened without a valid invitation link
  return <Navigate to="/login" replace />;
}
