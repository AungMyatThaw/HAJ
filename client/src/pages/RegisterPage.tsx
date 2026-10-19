import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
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
  Select,
  Table,
  Tooltip,
  ActionIcon,
  PasswordInput,
} from "@mantine/core";
import {
  IconCheck,
  IconAlertCircle,
  IconMail,
  IconArrowRight,
  IconArrowLeft,
  IconShieldCheck,
  IconLock,
  IconUser,
  IconCopy,
  IconLogout,
  IconPackage,
  IconEye,
  IconEyeOff,
  IconShieldLock,
} from "@tabler/icons-react";
import {
  registerAdmin,
  getAdmins,
  saveRegisterSessionApi,
  getRegisterSessionApi,
  deleteRegisterSessionApi,
  verifyOtp,
  loginSystemAdmin,
  getSystemAdmin,
  setSystemAdmin,
  clearSystemAdmin,
  createChiefRegistration,
  getChiefAdminClients,
  ChiefAdminClient,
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

  // System Admin auth state (for Step 1 - System Admin package assignment)
  const [systemAdmin, setSysAdminState] = useState(() => getSystemAdmin());
  const [sysAdminUsername, setSysAdminUsername] = useState("");
  const [sysAdminPassword, setSysAdminPassword] = useState("");
  const [sysAdminLoggingIn, setSysAdminLoggingIn] = useState(false);
  const [sysAdminLoginError, setSysAdminLoginError] = useState<string | null>(null);

  // Chief Admin Client list (for System Admin view)
  const [chiefAdminClients, setChiefAdminClients] = useState<ChiefAdminClient[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);

  // System Admin Step 1 Input States
  const [targetEmail, setTargetEmail] = useState("");
  const [packageLevel, setPackageLevel] = useState<string>("30");
  const [submittingPackage, setSubmittingPackage] = useState(false);
  const [createdSessionInfo, setCreatedSessionInfo] = useState<{
    email: string;
    packageLevel: number;
    sid: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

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

  // Load chief admin clients list for system admin
  const loadClients = async () => {
    setLoadingClients(true);
    try {
      const list = await getChiefAdminClients();
      setChiefAdminClients(list);
    } catch (err) {
      console.error("Failed to load chief admin clients:", err);
    } finally {
      setLoadingClients(false);
    }
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  useEffect(() => {
    if (!isChiefAdminFlow && systemAdmin) {
      loadClients();
    }
  }, [isChiefAdminFlow, systemAdmin]);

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
        setOtpSuccessMsg(session.otpSuccessMsg);

        // Map server step: step 4 or otpVerified -> chiefStep 2 (Profile Setup), else chiefStep 1 (OTP)
        const mappedStep = session.otpVerified || session.step >= 4 ? 2 : 1;
        setChiefStep(mappedStep);

        saveRegisterProgressLocal({
          step: mappedStep,
          email: session.email,
          packageLevel: session.packageLevel || 30,
          otpVerified: session.otpVerified,
          otpSuccessMsg: session.otpSuccessMsg,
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
        // Map chiefStep 1 -> backend step 3, chiefStep 2 -> backend step 4
        const backendStep = newChiefStep === 2 ? 4 : 3;
        await saveRegisterSessionApi({
          sid: currentSid,
          step: backendStep,
          email: newEmail,
          packageLevel: chiefPackageLevel,
          otpVerified: newOtpVerified,
          otpSuccessMsg: newOtpSuccessMsg,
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

  // ─── System Admin In-Page Login ──────────────────────────────────────────────
  const handleSysAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSysAdminLoginError(null);
    if (!sysAdminUsername.trim() || !sysAdminPassword) {
      setSysAdminLoginError("Please enter both username and password.");
      return;
    }

    setSysAdminLoggingIn(true);
    try {
      const res = await loginSystemAdmin(sysAdminUsername.trim(), sysAdminPassword);
      if (res.systemAdmin) {
        setSystemAdmin(res.systemAdmin);
        setSysAdminState(res.systemAdmin);
        setSysAdminUsername("");
        setSysAdminPassword("");
      }
    } catch (err: any) {
      setSysAdminLoginError(err.message || "Invalid system admin credentials.");
    } finally {
      setSysAdminLoggingIn(false);
    }
  };

  const handleSysAdminLogout = () => {
    clearSystemAdmin();
    setSysAdminState(null);
    setCreatedSessionInfo(null);
  };

  // ─── Step 1 (System Admin): Create Chief Admin Package Registration ──────────
  const handleCreatePackageRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setCreatedSessionInfo(null);

    const trimmedEmail = targetEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!trimmedEmail) {
      setErrors((prev) => ({ ...prev, email: "Chief admin email is required." }));
      return;
    }

    if (!emailRegex.test(trimmedEmail)) {
      setErrors((prev) => ({ ...prev, email: "Please enter a valid email address format." }));
      return;
    }

    // Check if email is already registered in admins
    const isRegistered = admins.some(
      (a) => a.email?.toLowerCase().trim() === trimmedEmail
    );
    if (isRegistered) {
      setErrors((prev) => ({
        ...prev,
        email: "This email address is already registered as an admin account.",
      }));
      return;
    }

    setSubmittingPackage(true);
    try {
      const res = await createChiefRegistration(trimmedEmail, Number(packageLevel));
      setCreatedSessionInfo({
        email: res.email,
        packageLevel: res.packageLevel,
        sid: res.sid,
      });
      setTargetEmail("");
      await loadClients();
    } catch (err: any) {
      setErrors((prev) => ({
        ...prev,
        general: err.message || "Failed to create chief admin registration.",
      }));
    } finally {
      setSubmittingPackage(false);
    }
  };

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
        await clearSession(sessionId);
        setErrors({
          general:
            err.message ||
            "Too many failed attempts. Registration session has been invalidated. Please contact system admin.",
        });
      } else {
        setErrors((prev) => ({
          ...prev,
          otpCode: err.message || "Invalid verification code. Please try again.",
        }));
      }
    } finally {
      setVerifyingOtp(false);
    }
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
      await clearSession(sessionId);
      setSuccess(true);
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

  const copyRegistrationUrl = (sid: string) => {
    const url = `${window.location.origin}/register?sid=${encodeURIComponent(sid)}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  // ===========================================================================
  // RENDER: CHIEF ADMIN ONBOARDING FLOW (?sid=...)
  // ===========================================================================
  if (isChiefAdminFlow) {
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
              {errors.general && (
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
                      <Text size="xs" c="dimmed" mt={4}>
                        We have dispatched a 6-digit code to <strong>{chiefEmail}</strong>
                      </Text>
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
                      }}
                      error={errors.otpCode}
                      maxLength={6}
                      required
                      leftSection={<IconShieldCheck size={16} color="#94A3B8" />}
                    />

                    <Button
                      type="submit"
                      fullWidth
                      loading={verifyingOtp}
                      className="btn-primary"
                      size="md"
                      rightSection={<IconArrowRight size={16} />}
                    >
                      Verify Code & Continue to Step 2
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
                    Registration Successful!
                  </Title>
                  <Text size="sm" c="dimmed" ta="center">
                    Chief Admin account <strong>{username}</strong> has been created successfully.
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
                    onClick={() => navigate("/login")}
                  >
                    Proceed to Login
                  </Button>
                </Stack>
              )}
            </Paper>
          </Container>
        </Box>
      </Box>
    );
  }

  // ===========================================================================
  // RENDER: SYSTEM ADMIN PORTAL (STEP 1: PACKAGE LEVEL SETUP)
  // ===========================================================================
  return (
    <Box style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Banner */}
      <Box
        style={{
          backgroundColor: "#0F172A",
          padding: "45px 20px 30px",
          textAlign: "center",
          borderBottom: "1px solid #1E293B",
        }}
      >
        <Group justify="center" mb="xs">
          <Badge color="blue" variant="filled" size="md">
            System Admin Panel
          </Badge>
        </Group>
        <Title
          ta="center"
          style={{
            fontFamily: "Greycliff CF, sans-serif",
            fontWeight: 900,
            color: "#FFFFFF",
            fontSize: "26px",
          }}
        >
          Chief Admin Registration & Package Control
        </Title>
        <Text size="sm" ta="center" mt={5} style={{ color: "#94A3B8" }}>
          Step 1: Input chief admin email and select package duration (30, 60, or 90 days)
        </Text>
      </Box>

      {/* Main Content Container */}
      <Box
        style={{
          backgroundColor: "var(--color-bg-page, #F8FAFC)",
          flex: 1,
          padding: "36px 20px 60px",
        }}
      >
        <Container size={740} style={{ width: "100%", maxWidth: "740px" }}>
          {/* If System Admin is NOT logged in: Prompt for credentials */}
          {!systemAdmin ? (
            <Paper withBorder shadow="sm" radius="md" p={32} bg="#FFFFFF">
              <Box style={{ textAlign: "center" }} mb={20}>
                <IconShieldLock size={46} color="#2563EB" style={{ marginBottom: "8px" }} />
                <Title order={3} size="h4" c="#1E293B">
                  System Admin Authentication Required
                </Title>
                <Text size="xs" c="dimmed" mt={4}>
                  Step 1 (package assignment) is restricted to system administrators only.
                </Text>
              </Box>

              {sysAdminLoginError && (
                <Alert
                  icon={<IconAlertCircle size={16} />}
                  color="red"
                  title="Authentication Error"
                  mb={18}
                  radius="md"
                  withCloseButton
                  onClose={() => setSysAdminLoginError(null)}
                >
                  {sysAdminLoginError}
                </Alert>
              )}

              <form onSubmit={handleSysAdminLogin} noValidate>
                <Stack gap="md">
                  <TextInput
                    label="System Admin Username"
                    placeholder="e.g. systemadmin"
                    value={sysAdminUsername}
                    onChange={(e) => setSysAdminUsername(e.target.value)}
                    required
                    leftSection={<IconUser size={16} color="#94A3B8" />}
                  />

                  <PasswordInput
                    label="Password"
                    placeholder="Enter system admin password"
                    value={sysAdminPassword}
                    onChange={(e) => setSysAdminPassword(e.target.value)}
                    required
                    leftSection={<IconLock size={16} color="#94A3B8" />}
                  />

                  <Button
                    type="submit"
                    fullWidth
                    loading={sysAdminLoggingIn}
                    color="blue"
                    size="md"
                    mt="sm"
                    rightSection={<IconArrowRight size={16} />}
                  >
                    Authenticate as System Admin
                  </Button>

                  <Group justify="space-between" mt="xs">
                    <Link
                      to="/system-admin/login"
                      style={{ color: "#2563EB", fontSize: "13px", textDecoration: "none" }}
                    >
                      Dedicated System Admin Login Page →
                    </Link>
                    <Link
                      to="/login"
                      style={{ color: "#64748B", fontSize: "13px", textDecoration: "none" }}
                    >
                      Regular Admin Login
                    </Link>
                  </Group>
                </Stack>
              </form>
            </Paper>
          ) : (
            /* System Admin is Logged In: Show Step 1 Form */
            <Stack gap="xl">
              {/* Admin status bar */}
              <Paper withBorder p="sm" radius="md" bg="#FFFFFF">
                <Group justify="space-between">
                  <Group gap="xs">
                    <Badge color="blue" variant="dot">
                      Logged in: {systemAdmin.username}
                    </Badge>
                    <Text size="xs" c="dimmed">
                      Role: System Administrator
                    </Text>
                  </Group>
                  <Button
                    variant="subtle"
                    color="red"
                    size="xs"
                    leftSection={<IconLogout size={14} />}
                    onClick={handleSysAdminLogout}
                  >
                    Log Out
                  </Button>
                </Group>
              </Paper>

              {/* Form Card for Step 1 */}
              <Paper withBorder shadow="sm" radius="md" p={30} bg="#FFFFFF">
                <Box mb={20}>
                  <Group gap="xs" mb={4}>
                    <IconPackage size={24} color="#2563EB" />
                    <Title order={3} size="h4" c="#1E293B">
                      Step 1: Set Package Level & Send Invitation
                    </Title>
                  </Group>
                  <Text size="xs" c="dimmed">
                    Enter the Chief Admin's email address and specify the charged package duration. The registration
                    link and OTP verification code will be dispatched directly to their email.
                  </Text>
                </Box>

                {errors.general && (
                  <Alert
                    icon={<IconAlertCircle size={16} />}
                    color="red"
                    title="Error"
                    mb={18}
                    radius="md"
                    withCloseButton
                    onClose={() => setErrors((prev) => ({ ...prev, general: null }))}
                  >
                    {errors.general}
                  </Alert>
                )}

                {/* Success Card when invitation is dispatched */}
                {createdSessionInfo && (
                  <Alert
                    icon={<IconCheck size={18} />}
                    color="green"
                    title="Chief Admin Package Initialized!"
                    mb={20}
                    radius="md"
                  >
                    <Text size="xs" c="#15803D" mb={6}>
                      Invitation email with OTP verification code was sent to{" "}
                      <strong>{createdSessionInfo.email}</strong> for a{" "}
                      <strong>{createdSessionInfo.packageLevel} Days Package</strong>.
                    </Text>
                    <Group gap="xs" mt={8}>
                      <TextInput
                        readOnly
                        size="xs"
                        value={`${window.location.origin}/register?sid=${encodeURIComponent(
                          createdSessionInfo.sid
                        )}`}
                        style={{ flex: 1 }}
                      />
                      <Tooltip label={copiedLink ? "Copied!" : "Copy Link"} withArrow>
                        <ActionIcon
                          variant="filled"
                          color={copiedLink ? "green" : "blue"}
                          size="md"
                          onClick={() => copyRegistrationUrl(createdSessionInfo.sid)}
                        >
                          <IconCopy size={14} />
                        </ActionIcon>
                      </Tooltip>
                    </Group>
                  </Alert>
                )}

                <form onSubmit={handleCreatePackageRegistration} noValidate>
                  <Stack gap="md">
                    <TextInput
                      label="Chief Admin Email"
                      placeholder="e.g. chiefadmin@clientcompany.com"
                      type="email"
                      value={targetEmail}
                      onChange={(e) => {
                        setTargetEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                      }}
                      error={errors.email}
                      required
                      leftSection={<IconMail size={16} color="#94A3B8" />}
                    />

                    <Select
                      label="Package Level (Duration)"
                      placeholder="Select package days"
                      value={packageLevel}
                      onChange={(val) => setPackageLevel(val || "30")}
                      data={[
                        { value: "30", label: "30 Days (Standard Package)" },
                        { value: "60", label: "60 Days (Extended Package)" },
                        { value: "90", label: "90 Days (Quarterly Package)" },
                      ]}
                      required
                      leftSection={<IconPackage size={16} color="#94A3B8" />}
                    />

                    <Button
                      type="submit"
                      fullWidth
                      loading={submittingPackage}
                      color="blue"
                      size="md"
                      mt="sm"
                      rightSection={<IconArrowRight size={16} />}
                    >
                      Confirm & Send Chief Admin Registration Link
                    </Button>
                  </Stack>
                </form>
              </Paper>

              {/* Client List Table: chiefAdminClientLists.json */}
              <Paper withBorder shadow="sm" radius="md" p={24} bg="#FFFFFF">
                <Group justify="space-between" mb="md">
                  <Box>
                    <Title order={4} size="h5" c="#1E293B">
                      Chief Admin Client Packages
                    </Title>
                    <Text size="xs" c="dimmed">
                      Records stored in chiefAdminClientLists.json
                    </Text>
                  </Box>
                  <Button variant="light" size="xs" onClick={loadClients} loading={loadingClients}>
                    Refresh
                  </Button>
                </Group>

                {chiefAdminClients.length === 0 ? (
                  <Text size="xs" c="dimmed" ta="center" py={16}>
                    No chief admin clients created yet.
                  </Text>
                ) : (
                  <Table.ScrollContainer minWidth={600}>
                    <Table striped highlightOnHover verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th style={{ fontSize: "12px" }}>Admin Email</Table.Th>
                          <Table.Th style={{ fontSize: "12px" }}>Package Level</Table.Th>
                          <Table.Th style={{ fontSize: "12px" }}>Status</Table.Th>
                          <Table.Th style={{ fontSize: "12px" }}>Company ID</Table.Th>
                          <Table.Th style={{ fontSize: "12px" }}>Start Date</Table.Th>
                          <Table.Th style={{ fontSize: "12px" }}>End Date</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {chiefAdminClients.map((client, idx) => (
                          <Table.Tr key={idx}>
                            <Table.Td style={{ fontSize: "12px", fontWeight: 600 }}>
                              {client.adminEmail}
                            </Table.Td>
                            <Table.Td style={{ fontSize: "12px" }}>
                              <Badge color="blue" variant="light" size="sm">
                                {client.packageLevel} Days
                              </Badge>
                            </Table.Td>
                            <Table.Td style={{ fontSize: "12px" }}>
                              <Badge
                                color={client.status === "active" ? "green" : "yellow"}
                                variant="filled"
                                size="sm"
                              >
                                {client.status}
                              </Badge>
                            </Table.Td>
                            <Table.Td style={{ fontSize: "12px" }}>
                              {client.companyId ? (
                                <Text size="xs" fw={700} c="green.8">
                                  #{client.companyId}
                                </Text>
                              ) : (
                                <Text size="xs" c="dimmed">
                                  Pending Profile
                                </Text>
                              )}
                            </Table.Td>
                            <Table.Td style={{ fontSize: "12px" }}>
                              {client.packageStartDate || "—"}
                            </Table.Td>
                            <Table.Td style={{ fontSize: "12px" }}>
                              {client.packageEndDate || "—"}
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Table.ScrollContainer>
                )}
              </Paper>
            </Stack>
          )}
        </Container>
      </Box>
    </Box>
  );
}
