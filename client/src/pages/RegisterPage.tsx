import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  Container,
  Paper,
  Title,
  Text,
  TextInput,
  Button,
  Group,
  Box,
  Alert,
  Divider,
  CloseButton,
  FileInput,
  Image,
  Badge,
  Stack,
} from "@mantine/core";
import {
  IconCheck,
  IconAlertCircle,
  IconMail,
  IconShieldCheck,
  IconBuilding,
  IconUser,
  IconLock,
  IconArrowRight,
  IconArrowLeft,
  IconClock,
  IconHourglassLow,
} from "@tabler/icons-react";
import {
  getCompanies,
  getAdmins,
  registerAdmin,
  requestAdminRegistration,
  checkRegistrationStatus,
  verifyOtp,
  saveRegisterSessionApi,
  getRegisterSessionApi,
  deleteRegisterSessionApi,
  getRegisterSessionByEmailApi,
  type Company,
  type AdminUser,
} from "../services/authService";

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
  companyName?: string | null;
  phoneNumber?: string | null;
  username?: string | null;
  email?: string | null;
  otpCode?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
  general?: string | null;
}

// localStorage key for persisting registration progress (same-browser fallback)
const REGISTER_STORAGE_KEY = "jkt_register_progress";

interface RegisterProgress {
  step: 1 | 2 | 3 | 4;
  email: string;
  otpVerified: boolean;
  otpSuccessMsg: string | null;
  sid?: string; // server session ID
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
    // ignore storage errors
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

  // Data for validation
  const [companies, setCompanies] = useState<Company[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  // Server session ID (kept in URL as ?sid=xxx)
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  // Stepper state: 1 = Email Request, 2 = Waiting Approval, 3 = OTP Verification, 4 = Profile Setup
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Email & Approval States
  const [email, setEmail] = useState("");
  const [requesting, setRequesting] = useState(false);

  // OTP & Verification States
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSuccessMsg, setOtpSuccessMsg] = useState<string | null>(null);

  // Profile Details States
  const [companyName, setCompanyName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [companyLogo, setCompanyLogo] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // UI state
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [success, setSuccess] = useState(false);

  // Password visibility states
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);

  // Ref to prevent duplicate session saves
  const savingRef = useRef(false);

  // ─── Restore session on mount ────────────────────────────────────────────────
  useEffect(() => {
    const sidFromUrl = searchParams.get("sid");

    const restoreSession = async () => {
      // Priority 1: sid from URL (works across browsers)
      if (sidFromUrl) {
        try {
          const session = await getRegisterSessionApi(sidFromUrl);
          setSessionId(session.sid);
          setStep(session.step);
          setEmail(session.email);
          setOtpVerified(session.otpVerified);
          setOtpSuccessMsg(session.otpSuccessMsg);
          // Also save to localStorage as backup
          saveRegisterProgressLocal({ ...session, sid: session.sid });
          setSessionLoaded(true);
          return;
        } catch (err: any) {
          // Expired or invalid link — kick back to Step 1
          console.warn("URL session verification failed:", err.message);
          clearRegisterProgressLocal();
          setSessionId(null);
          setStep(1);
          setEmail("");
          setSearchParams({}, { replace: true });
          setErrors({
            general: err.message || "This registration link is invalid or expired. Please start registration from Step 1.",
          });
          setSessionLoaded(true);
          return;
        }
      }

      // Priority 2: localStorage fallback (same browser)
      const saved = loadRegisterProgress();
      if (saved && saved.step > 1) {
        setStep(saved.step);
        setEmail(saved.email);
        setOtpVerified(saved.otpVerified);
        setOtpSuccessMsg(saved.otpSuccessMsg);
        if (saved.sid) {
          setSessionId(saved.sid);
          // Put sid back in URL
          setSearchParams({ sid: saved.sid }, { replace: true });
        }
      }
      setSessionLoaded(true);
    };

    restoreSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount only

  // ─── Save session to server whenever step/email/otp state changes ────────────
  const persistSession = useCallback(async (
    newStep: 1 | 2 | 3 | 4,
    newEmail: string,
    newOtpVerified: boolean,
    newOtpSuccessMsg: string | null,
    currentSid: string | null
  ) => {
    if (newStep <= 1 || !newEmail || savingRef.current) return;

    savingRef.current = true;
    try {
      const result = await saveRegisterSessionApi({
        sid: currentSid ?? undefined,
        step: newStep,
        email: newEmail,
        otpVerified: newOtpVerified,
        otpSuccessMsg: newOtpSuccessMsg,
      });

      const newSid = result.sid;
      setSessionId(newSid);

      // Update URL with sid only
      setSearchParams({ sid: newSid }, { replace: true });

      // Also save to localStorage as backup
      saveRegisterProgressLocal({
        step: newStep,
        email: newEmail,
        otpVerified: newOtpVerified,
        otpSuccessMsg: newOtpSuccessMsg,
        sid: newSid,
      });
    } catch (err) {
      console.warn("Failed to save session to server:", err);
      saveRegisterProgressLocal({
        step: newStep,
        email: newEmail,
        otpVerified: newOtpVerified,
        otpSuccessMsg: newOtpSuccessMsg,
        sid: currentSid ?? undefined,
      });
    } finally {
      savingRef.current = false;
    }
  }, [setSearchParams]);

  // ─── Clear session (server + localStorage + URL) ─────────────────────────────
  const clearSession = useCallback(async (sid: string | null) => {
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
  }, [setSearchParams]);

  // Load companies & admins for duplicate control
  const loadInitialData = async () => {
    try {
      const [companiesData, adminsData] = await Promise.all([
        getCompanies(),
        getAdmins(),
      ]);
      setCompanies(companiesData);
      setAdmins(adminsData);
    } catch (err) {
      console.error("Failed to load validation data:", err);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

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

  // Auto-polling for email approval in background when in Step 2
  useEffect(() => {
    if (step !== 2 || !email) return;

    let isMounted = true;

    const pollStatus = async () => {
      try {
        const res = await checkRegistrationStatus(email.trim());

        if (!isMounted) return;

        if (res.status === "approved") {
          const msg = `Registration approved by system admin! The 6-digit OTP code has been dispatched to ${email.trim()}.`;
          setOtpSuccessMsg(msg);
          setStep(3); // Auto-advance to Step 3 for OTP input!
          // Save updated state to server
          await persistSession(3, email.trim(), false, msg, sessionId);

        } else if (res.status === "rejected") {
          // Admin rejected — clear session and reset to Step 1 with error
          await clearSession(sessionId);
          setStep(1);
          setEmail("");
          setOtpSuccessMsg(null);
          setErrors((prev) => ({
            ...prev,
            general: "Your registration request was rejected by the system admin. Please contact the admin or try with a different email.",
          }));
        }
      } catch (err) {
        console.warn("Polling status error:", err);
      }
    };

    pollStatus();
    const interval = setInterval(pollStatus, 3000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [step, email, sessionId, persistSession]);

  // ─── Universal session sync: keep ALL open tabs in sync ─────────────────────
  // Polls the server session every 4s at Steps 2–4.
  // If another tab has advanced the step (e.g. Tab B goes to Step 4),
  // this tab will automatically sync up to match.
  // If the session is gone (registration completed), this tab also shows success.
  useEffect(() => {
    if (!sessionId || step < 2) return;

    let isMounted = true;

    const syncSession = async () => {
      try {
        const serverSession = await getRegisterSessionApi(sessionId);

        if (!isMounted) return;

        // Sync step upward if the server session is ahead
        if (serverSession.step > step) {
          setStep(serverSession.step as 1 | 2 | 3 | 4);
          setEmail(serverSession.email);
          setOtpVerified(serverSession.otpVerified);
          if (serverSession.otpSuccessMsg) {
            setOtpSuccessMsg(serverSession.otpSuccessMsg);
          }
          // Update localStorage too
          saveRegisterProgressLocal({
            step: serverSession.step as 1 | 2 | 3 | 4,
            email: serverSession.email,
            otpVerified: serverSession.otpVerified,
            otpSuccessMsg: serverSession.otpSuccessMsg,
            sid: sessionId,
          });
        }
      } catch {
        if (!isMounted) return;
        // Session not found on server — it was deleted after successful registration
        // If we were at Step 4, show success on this tab too
        if (step === 4 && !success) {
          setSuccess(true);
          clearRegisterProgressLocal();
          setSessionId(null);
          setSearchParams({}, { replace: true });
        }
      }
    };

    const interval = setInterval(syncSession, 4000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, step, success]);



  // Handle Step 1: Submit Registration Request
  const handleRequestRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors((prev) => ({ ...prev, email: null, general: null }));

    const trimmedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!trimmedEmail) {
      setErrors((prev) => ({ ...prev, email: "Email address is required." }));
      return;
    }

    if (!emailRegex.test(trimmedEmail)) {
      setErrors((prev) => ({ ...prev, email: "Please enter a valid email address." }));
      return;
    }

    // Check if email already registered
    const isRegistered = admins.some(
      (a) => a.email?.toLowerCase().trim() === trimmedEmail
    );
    if (isRegistered) {
      setErrors((prev) => ({
        ...prev,
        email: "This email address is already registered. Please log in.",
      }));
      return;
    }

    setRequesting(true);
    try {
      // First, check if there's an existing session for this email
      try {
        const existingSession = await getRegisterSessionByEmailApi(trimmedEmail);
        // Session found — restore user to their saved step
        setSessionId(existingSession.sid);
        setEmail(existingSession.email);
        setStep(existingSession.step);
        setOtpVerified(existingSession.otpVerified);
        setOtpSuccessMsg(existingSession.otpSuccessMsg);
        setSearchParams({ sid: existingSession.sid }, { replace: true });
        saveRegisterProgressLocal({
          ...existingSession,
          sid: existingSession.sid,
        });
        setRequesting(false);
        return; // Skip registration request — user is restored
      } catch {
        // No existing session — proceed with new registration request
      }

      await requestAdminRegistration(trimmedEmail);
      setEmail(trimmedEmail); // Ensure normalized email is stored
      setStep(2); // Advance to Step 2: Waiting Approval!
      // Save session to server and get sid for URL
      await persistSession(2, trimmedEmail, false, null, sessionId);
    } catch (err: any) {
      setErrors((prev) => ({
        ...prev,
        email: err.message || "Failed to submit registration request.",
      }));
    } finally {
      setRequesting(false);
    }
  };

  // Handle Step 3: Verify OTP Code
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors((prev) => ({ ...prev, otpCode: null, general: null }));

    if (!otpCode.trim()) {
      setErrors((prev) => ({ ...prev, otpCode: "Please enter the 6-digit verification code." }));
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await verifyOtp(email.trim(), otpCode.trim());
      const msg = "OTP verified successfully! Please fill out your company & admin profile details.";
      setOtpVerified(true);
      setOtpSuccessMsg(msg);
      setStep(4); // Advance to Step 4: Profile Details!
      // Save updated state to server
      await persistSession(4, email.trim(), true, msg, sessionId);
    } catch (err: any) {
      if (err.sessionInvalidated) {
        // Too many failed attempts -> Session is deleted by backend, reset to Step 1
        await clearSession(sessionId);
        setStep(1);
        setEmail("");
        setOtpCode("");
        setErrors({
          general: err.message || "Too many failed attempts. Registration session has been cancelled. Please start over from Step 1.",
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

  // Real-time validations for Company Name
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
          companyName: "Company name already exists. Please enter a unique company name.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, companyName: null }));
      }
    } else {
      setErrors((prev) => ({ ...prev, companyName: null }));
    }
  };

  // Real-time validations for Phone Number
  const handlePhoneNumberChange = (value: string) => {
    const sanitized = value.replace(/[^0-9+\s()-]/g, "");
    setPhoneNumber(sanitized);

    const trimmed = sanitized.trim();
    if (trimmed) {
      const exists = companies.some((c) => {
        const p1 = (c.phoneNumber || "").trim();
        const p2 = ((c as any).companyPhone || "").trim();
        return p1 === trimmed || p2 === trimmed;
      });
      if (exists) {
        setErrors((prev) => ({
          ...prev,
          phoneNumber: "Company phone number is already registered under another company.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, phoneNumber: null }));
      }
    } else {
      setErrors((prev) => ({ ...prev, phoneNumber: null }));
    }
  };

  // Real-time validations for Username
  const handleUsernameChange = (value: string) => {
    setUsername(value);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      setErrors((prev) => ({ ...prev, username: null }));
    } else {
      const isTaken = admins.some(
        (a) =>
          a.username?.toLowerCase().trim() === trimmed ||
          a.name?.toLowerCase().trim() === trimmed
      );
      if (isTaken) {
        setErrors((prev) => ({
          ...prev,
          username: "Username or Admin name is already taken. Please choose a different username.",
        }));
      } else {
        setErrors((prev) => ({ ...prev, username: null }));
      }
    }
  };

  // Real-time validations for Password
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

  // Submit Step 4 Form (Final Registration)
  const handleSubmitFinal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setSuccess(false);

    const clientErrors: RegisterFormErrors = {};

    if (!companyName.trim()) {
      clientErrors.companyName = "Company name is required.";
    } else if (
      companies.some(
        (c) => c.name.toLowerCase().trim() === companyName.trim().toLowerCase()
      )
    ) {
      clientErrors.companyName = "Company name already exists. Please enter a unique company name.";
    }

    if (phoneNumber.trim()) {
      const trimmedPhone = phoneNumber.trim();
      const phoneExists = companies.some((c) => {
        const p1 = (c.phoneNumber || "").trim();
        const p2 = ((c as any).companyPhone || "").trim();
        return p1 === trimmedPhone || p2 === trimmedPhone;
      });
      if (phoneExists) {
        clientErrors.phoneNumber = "Company phone number is already registered under another company.";
      }
    }

    if (!username.trim()) {
      clientErrors.username = "Username is required.";
    } else if (
      admins.some(
        (a) =>
          a.username?.toLowerCase().trim() === username.trim().toLowerCase() ||
          a.name?.toLowerCase().trim() === username.trim().toLowerCase()
      )
    ) {
      clientErrors.username = "Username or Admin name is already taken. Please choose a different username.";
    }

    if (!password) {
      clientErrors.password = "Password is required.";
    } else if (password.length < 8) {
      clientErrors.password = "Password must be at least 8 characters long.";
    }

    if (password !== confirmPassword) {
      clientErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setLoading(true);

    const payload = {
      companyType: "new",
      companyName: companyName.trim(),
      phoneNumber: phoneNumber.trim(),
      username: username.trim(),
      email: email.trim(),
      password,
      confirmPassword,
    };

    try {
      await registerAdmin(payload, companyLogo);
      // Clear persisted progress on successful registration (server + local)
      await clearSession(sessionId);
      setSuccess(true);
      await loadInitialData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("username is already taken")) {
        setErrors({ username: msg });
      } else if (
        msg.toLowerCase().includes("company name is required") ||
        msg.toLowerCase().includes("company name already exists")
      ) {
        setErrors({ companyName: msg });
      } else if (msg.toLowerCase().includes("company phone number")) {
        setErrors({ phoneNumber: msg });
      } else {
        setErrors({ general: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Banner */}
      <Box
        style={{
          backgroundColor: "var(--color-primary-base)",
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
          Admin Registration
        </Title>
        <Text size="sm" ta="center" mt={5} style={{ color: "rgba(255,255,255,0.85)" }}>
          Register your company profile with system admin approval
        </Text>
      </Box>

      {/* Main Content Container */}
      <Box
        style={{
          backgroundColor: "var(--color-bg-page)",
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "30px 20px 60px",
        }}
      >
        <Container size={650} style={{ width: "100%", maxWidth: "650px" }}>
          {/* 4-Step Stepper Header */}
          <Paper withBorder p="md" radius="md" mb="lg" bg="#FFFFFF">
            <Group justify="space-between" align="center" style={{ flexWrap: "nowrap" }}>
              {/* Step 1 Badge */}
              <Group gap={6} style={{ flex: 1 }}>
                <Badge
                  circle
                  size="md"
                  color={step === 1 ? "blue" : "green"}
                  variant="filled"
                >
                  {step > 1 ? <IconCheck size={12} /> : "1"}
                </Badge>
                <Box>
                  <Text size="xs" fw={700} c={step === 1 ? "blue" : "green"}>
                    Step 1: Request
                  </Text>
                  <Text size="xs" c="dimmed">
                    Enter Email
                  </Text>
                </Box>
              </Group>

              <Text size="xs" fw={600} c="dimmed">
                →
              </Text>

              {/* Step 2 Badge */}
              <Group gap={6} style={{ flex: 1 }}>
                <Badge
                  circle
                  size="md"
                  color={step === 2 ? "yellow" : step > 2 ? "green" : "gray"}
                  variant={step === 2 ? "filled" : step > 2 ? "filled" : "outline"}
                >
                  {step > 2 ? <IconCheck size={12} /> : "2"}
                </Badge>
                <Box>
                  <Text size="xs" fw={700} c={step === 2 ? "yellow.8" : step > 2 ? "green" : "gray"}>
                    Step 2: Waiting
                  </Text>
                  <Text size="xs" c="dimmed">
                    Approval
                  </Text>
                </Box>
              </Group>

              <Text size="xs" fw={600} c="dimmed">
                →
              </Text>

              {/* Step 3 Badge */}
              <Group gap={6} style={{ flex: 1 }}>
                <Badge
                  circle
                  size="md"
                  color={step === 3 ? "blue" : step > 3 ? "green" : "gray"}
                  variant={step === 3 ? "filled" : step > 3 ? "filled" : "outline"}
                >
                  {step > 3 ? <IconCheck size={12} /> : "3"}
                </Badge>
                <Box>
                  <Text size="xs" fw={700} c={step === 3 ? "blue" : step > 3 ? "green" : "gray"}>
                    Step 3: OTP
                  </Text>
                  <Text size="xs" c="dimmed">
                    Verify Code
                  </Text>
                </Box>
              </Group>

              <Text size="xs" fw={600} c="dimmed">
                →
              </Text>

              {/* Step 4 Badge */}
              <Group gap={6} style={{ flex: 1 }}>
                <Badge
                  circle
                  size="md"
                  color={step === 4 ? "blue" : "gray"}
                  variant={step === 4 ? "filled" : "outline"}
                >
                  4
                </Badge>
                <Box>
                  <Text size="xs" fw={700} c={step === 4 ? "blue" : "gray"}>
                    Step 4: Profile
                  </Text>
                  <Text size="xs" c="dimmed">
                    Details
                  </Text>
                </Box>
              </Group>
            </Group>
          </Paper>

          {/* Form Card Paper */}
          <Paper
            withBorder
            shadow="sm"
            radius="md"
            className="card-paper"
            p={30}
            style={{ width: "100%", boxSizing: "border-box" }}
          >
            {errors.general && (
              <Alert
                icon={<IconAlertCircle size={16} />}
                color="red"
                title="Registration Notice"
                mb={20}
                radius="md"
                withCloseButton
                onClose={() => setErrors((prev) => ({ ...prev, general: null }))}
              >
                {errors.general}
              </Alert>
            )}

            {/* ========================================================= */}
            {/* STEP 1: Request Registration (Enter Email)                */}
            {/* ========================================================= */}
            {step === 1 && (
              <form onSubmit={handleRequestRegistration} noValidate>
                <Stack gap="md">
                  <Box style={{ textAlign: "center" }} mb={5}>
                    <IconMail size={42} color="#2563EB" style={{ marginBottom: "8px" }} />
                    <Title order={3} size="h4" c="#1E293B">
                      Request Admin Registration
                    </Title>
                    <Text size="xs" c="dimmed" mt={4}>
                      Step 1 of 4: Enter your email address to submit a registration request.
                    </Text>
                  </Box>

                  <TextInput
                    label="Admin Registration Email"
                    placeholder="e.g. admin@company.com"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmail(val);
                      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                      if (!val.trim()) {
                        setErrors((prev) => ({ ...prev, email: null }));
                      } else if (!emailRegex.test(val.trim())) {
                        setErrors((prev) => ({ ...prev, email: "Please enter a valid email address (e.g. admin@company.com)." }));
                      } else {
                        setErrors((prev) => ({ ...prev, email: null }));
                      }
                    }}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                      if (val && !emailRegex.test(val)) {
                        setErrors((prev) => ({ ...prev, email: "Please enter a valid email address (e.g. admin@company.com)." }));
                      }
                    }}
                    error={errors.email}
                    required
                    leftSection={<IconMail size={16} color="#94A3B8" />}
                  />

                  <Button
                    type="submit"
                    fullWidth
                    mt="sm"
                    loading={requesting}
                    className="btn-primary"
                    rightSection={<IconArrowRight size={16} />}
                  >
                    Submit Registration Request
                  </Button>

                  <Text size="sm" ta="center" mt={4} c="dimmed">
                    Already have an account?{" "}
                    <Link
                      to="/login"
                      style={{ color: "var(--color-primary-base)", fontWeight: 600, textDecoration: "none" }}
                    >
                      Log in here
                    </Link>
                  </Text>
                </Stack>
              </form>
            )}

            {/* ========================================================= */}
            {/* STEP 2: Waiting Approval Screen                           */}
            {/* ========================================================= */}
            {step === 2 && (
              <Stack gap="md" style={{ textAlign: "center" }} py={10}>
                <IconHourglassLow size={48} color="#D97706" style={{ margin: "0 auto" }} />

                <Alert icon={<IconClock size={20} />} color="yellow" radius="md">
                  <Text size="sm" fw={600} c="#92400E">
                    Your registration is waiting for system admin approval.
                  </Text>
                  <Text size="sm" mt={4} c="#78350F">
                    Once approved, an OTP code will be sent to your email.
                  </Text>
                </Alert>



                <Button
                  size="xs"
                  variant="subtle"
                  color="gray"
                  leftSection={<IconArrowLeft size={14} />}
                  onClick={async () => {
                    await clearSession(sessionId);
                    setStep(1);
                    setEmail("");
                  }}
                  style={{ alignSelf: "center", marginTop: "8px" }}
                >
                  Change Email
                </Button>
              </Stack>
            )}

            {/* ========================================================= */}
            {/* STEP 3: OTP Code Verification                             */}
            {/* ========================================================= */}
            {step === 3 && (
              <form onSubmit={handleVerifyOtp} noValidate>
                <Stack gap="md">
                  <Box style={{ textAlign: "center" }} mt={5}>
                    <IconShieldCheck size={44} color="#2563EB" style={{ marginBottom: "6px" }} />
                    <Title order={3} size="h4" c="#1E293B">
                      Step 3: Enter OTP Verification Code
                    </Title>
                    <Text size="xs" c="orange.7" mt={4}>
                      ⏳ OTP code expires <strong>48 hours</strong> after admin approval.
                    </Text>
                  </Box>

                  <TextInput
                    label="6-Digit OTP Code"
                    placeholder="Enter 6-digit code"
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value);
                      if (errors.otpCode) {
                        setErrors((prev) => ({ ...prev, otpCode: null }));
                      }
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
                    rightSection={<IconArrowRight size={16} />}
                  >
                    Verify Code & Continue to Profile Setup
                  </Button>

                  <Button
                    size="xs"
                    variant="subtle"
                    color="gray"
                    leftSection={<IconArrowLeft size={14} />}
                    onClick={async () => {
                      await clearSession(sessionId);
                      setStep(1);
                      setEmail("");
                      setOtpCode("");
                      setOtpSuccessMsg(null);
                    }}
                    style={{ alignSelf: "center" }}
                  >
                    Change Email
                  </Button>
                </Stack>
              </form>
            )}

            {/* ========================================================= */}
            {/* STEP 4: Company Profile Details & Admin Credentials       */}
            {/* ========================================================= */}
            {step === 4 && !success && (
              <form onSubmit={handleSubmitFinal} noValidate>
                <Stack gap="sm">
                  {/* Verified Email Banner */}
                  <Paper bg="#F0FDF4" p="xs" radius="md" style={{ border: "1px solid #BBF7D0" }} mb={5}>
                    <Group justify="space-between" align="center">
                      <Group gap="xs">
                        <IconCheck size={18} color="#16A34A" />
                        <Box>
                          <Text size="xs" fw={700} c="#15803D">
                            Step 4: Email Verified & Approved
                          </Text>
                          <Text size="xs" c="#166534">
                            {email}
                          </Text>
                        </Box>
                      </Group>
                    </Group>
                  </Paper>

                  <Divider my="xs" label="Company Profile Details" labelPosition="center" />

                  <TextInput
                    label="Company Name"
                    placeholder="Enter unique company name"
                    value={companyName}
                    onChange={(e) => handleCompanyNameChange(e.target.value)}
                    error={errors.companyName}
                    required
                    leftSection={<IconBuilding size={16} color="#94A3B8" />}
                    rightSection={
                      companyName ? (
                        <CloseButton
                          aria-label="Clear company name"
                          onClick={() => handleCompanyNameChange("")}
                        />
                      ) : null
                    }
                  />

                  <TextInput
                    label="Company Phone Number"
                    placeholder="e.g. +1 555-0199"
                    value={phoneNumber}
                    onChange={(e) => handlePhoneNumberChange(e.target.value)}
                    error={errors.phoneNumber}
                    rightSection={
                      phoneNumber ? (
                        <CloseButton
                          aria-label="Clear phone number"
                          onClick={() => handlePhoneNumberChange("")}
                        />
                      ) : null
                    }
                  />

                  <FileInput
                    label="Company Logo (Optional)"
                    placeholder="Upload logo file"
                    accept="image/png,image/jpeg,image/jpg,image/gif,image/webp,image/svg+xml"
                    value={companyLogo}
                    onChange={setCompanyLogo}
                    clearable
                  />

                  {logoPreview && (
                    <Box
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        padding: "8px 12px",
                        backgroundColor: "#F8FAFC",
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                      }}
                    >
                      <Image
                        src={logoPreview}
                        alt="Logo Preview"
                        w={40}
                        h={40}
                        fit="cover"
                        radius="md"
                        style={{ border: "1px solid #CBD5E1" }}
                      />
                      <Box style={{ minWidth: 0, flex: 1 }}>
                        <Text size="xs" fw={600} c="#1E293B">Logo Preview</Text>
                        <Text size="xs" c="dimmed" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {companyLogo?.name}
                        </Text>
                      </Box>
                    </Box>
                  )}

                  <Divider my="xs" label="Admin Credentials" labelPosition="center" />

                  <TextInput
                    label="Admin Username"
                    placeholder="admin_username"
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    error={errors.username}
                    required
                    leftSection={<IconUser size={16} color="#94A3B8" />}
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
                    label="Password"
                    placeholder="Minimum 8 characters"
                    type={passwordVisible ? "text" : "password"}
                    value={password}
                    onChange={(e) => handlePasswordChange(e.target.value)}
                    error={errors.password}
                    required
                    leftSection={<IconLock size={16} color="#94A3B8" />}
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
                    placeholder="Re-enter password"
                    type={confirmPasswordVisible ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => handleConfirmPasswordChange(e.target.value)}
                    error={errors.confirmPassword}
                    required
                    leftSection={<IconLock size={16} color="#94A3B8" />}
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
                    mt="md"
                    loading={loading}
                    className="btn-primary"
                  >
                    Complete Admin Registration
                  </Button>

                  <Button
                    size="xs"
                    variant="subtle"
                    color="gray"
                    leftSection={<IconArrowLeft size={14} />}
                    onClick={async () => {
                      await clearSession(sessionId);
                      setStep(1);
                      setEmail("");
                      setOtpCode("");
                      setOtpSuccessMsg(null);
                      setOtpVerified(false);
                      setCompanyName("");
                      setPhoneNumber("");
                      setUsername("");
                      setPassword("");
                      setConfirmPassword("");
                      setErrors({});
                    }}
                    style={{ alignSelf: "center" }}
                  >
                    Change Email
                  </Button>
                </Stack>
              </form>
            )}

            {/* Success State Screen */}
            {success && (
              <Stack gap="md" align="center" py={20}>
                <Badge circle size="xl" color="green" variant="filled" style={{ width: 60, height: 60 }}>
                  <IconCheck size={36} />
                </Badge>
                <Title order={3} ta="center" c="#15803D">
                  Registration Successful!
                </Title>
                <Text size="sm" c="dimmed" ta="center">
                  Your company profile <strong>{companyName}</strong> and admin account <strong>{username}</strong> have been created and approved.
                </Text>

                <Button
                  fullWidth
                  mt="md"
                  className="btn-primary"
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
