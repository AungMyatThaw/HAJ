import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  AppShell,
  Container,
  Group,
  Text,
  Title,
  Anchor,
  Button,
  Paper,
  Stack,
  TextInput,
  Checkbox,
  FileInput,
  SimpleGrid,
  Alert,
  Divider,
  Modal,
  List,
} from "@mantine/core";
import { IconUpload, IconFileCheck, IconAlertCircle, IconArrowLeft } from "@tabler/icons-react";
import ClientSiteHeader from "../components/ClientSiteHeader";
import TermsModal from '../components/TermsModal';
import ClientSiteFooter from "../components/ClientSiteFooter";

interface FormErrors {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  birthDate?: string | null;
  terms?: string | null;
  cv?: string | null;
  general?: string | null;
}

interface ApplyFormValues {
  name: string;
  email: string;
  phone: string;
  birthDate: string;
  termsAccepted: boolean;
  cvFile: File | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateForm(values: ApplyFormValues): FormErrors {
  const errors: FormErrors = {};

  const trimmedName = values.name.trim();
  const trimmedEmail = values.email.trim();
  const trimmedPhone = values.phone.trim();

  if (!trimmedName) errors.name = "Full name is required.";

  if (!trimmedEmail) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!trimmedPhone) errors.phone = "Phone number is required.";
  if (
    values.birthDate.trim() &&
    !/^\d{4}-\d{2}-\d{2}$/.test(values.birthDate.trim())
  ) {
    errors.birthDate = "Please enter a valid birth date.";
  }
  if (!values.termsAccepted) errors.terms = "You must accept the terms and conditions to continue.";
  if (values.termsAccepted && !values.cvFile) errors.cv = "Please upload your CV.";

  return errors;
}

function ApplyJob() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [cvFile, setCvFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [termsOpen, setTermsOpen] = useState(false);
  const [isBackHovered, setIsBackHovered] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const clientErrors = validateForm({
      name,
      email,
      phone,
      birthDate,
      termsAccepted,
      cvFile,
    });

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("jobId", id ?? "");
      formData.append("name", trimmedName);
      formData.append("email", trimmedEmail);
      formData.append("phone", trimmedPhone);
      if (birthDate.trim()) formData.append("birthDate", birthDate.trim());
      if (cvFile) formData.append("cv", cvFile);

      const response = await fetch("http://localhost:5000/api/applications", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Submission failed. Please try again.");
      }

      setSubmitted(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setErrors({ general: message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell header={{ height: 60 }} footer={{ height: "auto" }} padding="md">
      <ClientSiteHeader />

      {/* --- MAIN CONTENT --- */}
      <AppShell.Main bg="gray.0">
        <Container size={600} py="xl">
          {!submitted && (
            <Group justify="flex-end" mb="md">
              <Button
                className="btn-outline-transparent-green"
                size="sm"
                radius="md"
                leftSection={<IconArrowLeft size={16} color={isBackHovered ? "#FFFFFF" : "#16A34A"} />}
                style={{
                  backgroundColor: isBackHovered ? "#16A34A" : "transparent",
                  color: isBackHovered ? "#FFFFFF" : "#16A34A",
                  border: "1.5px solid #16A34A",
                  transition: "all 0.2s ease",
                }}
                onMouseEnter={() => setIsBackHovered(true)}
                onMouseLeave={() => setIsBackHovered(false)}
                onClick={() => {
                  if (window.history.length > 1) {
                    navigate(-1);
                  } else if (id) {
                    navigate(`/jobs/${id}`);
                  } else {
                    navigate("/jobs");
                  }
                }}
              >
                Back
              </Button>
            </Group>
          )}

          {submitted ? (
            <Paper shadow="sm" p="xl" radius="md" withBorder bg="white">
              <Stack align="center" gap="sm" py="xl">
                <IconFileCheck size={48} color="var(--mantine-color-green-6)" />
                <Title order={2} size="h3" ta="center">Application Submitted</Title>
                <Text size="sm" c="dimmed" ta="center">
                  Thanks, {name || "there"}! Your application has been sent to the employer.
                  You'll hear back if they'd like to move forward.
                </Text>
                <Button
                  className="btn-modal-confirm"
                  size="sm"
                  mt="md"
                  style={{
                    backgroundColor: "#16A34A",
                    color: "#FFFFFF",
                    fontWeight: 600,
                  }}
                  onClick={() => navigate("/jobs")}
                >
                  Back to Jobs
                </Button>
              </Stack>
            </Paper>
          ) : (
            <Paper shadow="sm" p="xl" radius="md" withBorder bg="white">
              <Title order={1} size="h3">Job Application</Title>
              <Text size="sm" c="dimmed" mt={4} mb="lg">
                Fill your details and CV.
              </Text>

              {errors.general && (
                <Alert color="red" title="Error" icon={<IconAlertCircle size={16} />} mb="lg" radius="md">
                  <Text size="sm">{errors.general}</Text>
                </Alert>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <Stack gap="md">
                  <TextInput
                    size="sm"
                    label="Full Name"
                    placeholder="Mg Mg"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errors.name) setErrors({ ...errors, name: null });
                    }}
                    error={errors.name}
                    required
                  />

                  <TextInput
                    size="sm"
                    label="Email Address"
                    placeholder="mg@example.com"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors({ ...errors, email: null });
                    }}
                    error={errors.email}
                    required
                  />

                  <TextInput
                    size="sm"
                    label="Phone Number"
                    placeholder="+95 123 345 678"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (errors.phone) setErrors({ ...errors, phone: null });
                    }}
                    error={errors.phone}
                    required
                  />

                  <TextInput
                    size="sm"
                    label="Birth Date"
                    placeholder="YYYY-MM-DD"
                    type="date"
                    value={birthDate}
                    onChange={(e) => {
                      setBirthDate(e.target.value);
                      if (errors.birthDate) setErrors({ ...errors, birthDate: null });
                    }}
                    error={errors.birthDate}
                  />

                  <Divider my="xs" />

                  <Checkbox
                    size="sm"
                    color="#16A34A"
                    checked={termsAccepted}
                    onChange={(e) => {
                      const checked = e.currentTarget.checked;
                      setTermsAccepted(checked);
                      if (errors.terms) setErrors({ ...errors, terms: null });
                      // Clear any selected file + its error if terms are unchecked again
                      if (!checked) {
                        setCvFile(null);
                        if (errors.cv) setErrors({ ...errors, cv: null });
                      }
                    }}
                    styles={{
                      input: {
                        cursor: "pointer",
                      },
                    }}
                    label={
                      <Text size="sm">
                        I have read and agree to the{" "}
                        <Anchor
                          component="button"
                          type="button"
                          size="sm"
                          c="#16A34A"
                          style={{ color: "#16A34A", fontWeight: 600 }}
                          onClick={(e) => {
                            e.preventDefault();
                            setTermsOpen(true);
                          }}
                        >
                          Terms and Conditions & Privacy Policy
                        </Anchor>
                        .
                      </Text>
                    }
                    error={errors.terms}
                  />

                  <FileInput
                    size="sm"
                    label="Upload CV"
                    placeholder={termsAccepted ? "Choose a file (PDF, DOC, DOCX)" : "Accept the terms above to enable upload"}
                    leftSection={<IconUpload size={16} color="var(--mantine-color-gray-6)" />}
                    accept=".pdf,.doc,.docx"
                    value={cvFile}
                    onChange={(file) => {
                      setCvFile(file);
                      if (errors.cv) setErrors({ ...errors, cv: null });
                    }}
                    error={errors.cv}
                    disabled={!termsAccepted}
                    required
                    clearable
                  />

                  <Button
                    type="submit"
                    className="btn-modal-confirm"
                    size="sm"
                    fullWidth
                    mt="md"
                    loading={submitting}
                    disabled={!termsAccepted}
                    style={{
                      backgroundColor: !termsAccepted ? "#94A3B8" : "#16A34A",
                      color: "#FFFFFF",
                      fontWeight: 600,
                    }}
                  >
                    Submit Application
                  </Button>
                </Stack>
              </form>
              <TermsModal opened={termsOpen} onClose={() => setTermsOpen(false)} />
            </Paper>
          )}
        </Container>
      </AppShell.Main>

      {/* Footer */}
      <ClientSiteFooter />
    </AppShell>
  );
}

export default ApplyJob;