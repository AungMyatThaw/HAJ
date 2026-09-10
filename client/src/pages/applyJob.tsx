import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  AppShell,
  Container,
  Group,
  Box,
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
  UnstyledButton,
  Modal

} from "@mantine/core";
import { IconUpload, IconFileCheck, IconAlertCircle } from "@tabler/icons-react";

interface FormErrors {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  gender?: string | null;
  age?: string | null;
  terms?: string | null;
  cv?: string | null;
  general?: string | null;
}

interface ApplyFormValues {
  name: string;
  email: string;
  phone: string;
  gender: string;
  age: string;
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
  if (!values.gender) errors.gender = "Please select a gender";
  if (!values.age.trim()) errors.age = "Age is required";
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
  const [gender, setGender] = useState("");
  const [age, setAge] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [cvFile, setCvFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [termsOpen, setTermsOpen] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const clientErrors = validateForm({
      name,
      email,
      phone,
      gender,
      age,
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
      formData.append("gender", gender);
      formData.append("age", age);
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
    <AppShell header={{ height: 70 }} footer={{ height: "auto" }} padding="md">
      {/* Header */}
      <AppShell.Header withBorder>
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between">
            <Group>
              <Box
                component="span"
                style={{
                  backgroundColor: "var(--mantine-color-green-filled)",
                  color: "white",
                  padding: "4px 8px",
                  borderRadius: "4px",
                  fontWeight: 800,
                  fontSize: "1.2rem",
                }}
              >
                J
              </Box>
              <Text fw={800} size="xl" style={{ letterSpacing: "-0.5px" }}>
                JobPortal
              </Text>
            </Group>

            <Group gap="xl" visibleFrom="sm">
              <Anchor component="button" size="sm" fw={500} c="dimmed">Home</Anchor>
              <Anchor component="button" size="sm" fw={500} c="dimmed">About</Anchor>
              <Anchor component="button" size="sm" fw={500} c="dimmed">Companies</Anchor>
            </Group>

            <Group gap="md">
              <Button variant="filled" color="green" size="sm" radius="md" onClick={() => navigate("/")}>
                Browse Jobs
              </Button>
            </Group>
          </Group>
        </Container>
      </AppShell.Header>

      {/* --- MAIN CONTENT --- */}
      <AppShell.Main bg="gray.0">
        <Container size={600} py="xl">
          {submitted ? (
            <Paper shadow="sm" p="xl" radius="md" withBorder bg="white">
              <Stack align="center" gap="sm" py="xl">
                <IconFileCheck size={48} color="var(--mantine-color-green-6)" />
                <Title order={2} size="h3" ta="center">Application Submitted</Title>
                <Text size="sm" c="dimmed" ta="center">
                  Thanks, {name || "there"}! Your application has been sent to the employer.
                  You'll hear back if they'd like to move forward.
                </Text>
                <Button color="green" size="sm" mt="md" onClick={() => navigate("/")}>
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

                  <Box>
                    <Text size="sm" fw={500} mb={4}>
                      Gender <Text component="span" c="red">*</Text>
                    </Text>
                    <Box
                      style={{
                        display: "flex",
                        backgroundColor: "#F1F5F9",
                        padding: "3px",
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0",
                        gap: "4px",
                        width: "100%",
                      }}
                    >
                      <UnstyledButton
                        type="button"
                        onClick={() => {
                          setGender("male");
                          if (errors.gender) setErrors({ ...errors, gender: null });
                        }}
                        style={{
                          flex: 1,
                          textAlign: "center",
                          padding: "4px 12px",
                          borderRadius: "6px",
                          fontWeight: 600,
                          fontSize: "0.875rem",
                          backgroundColor: gender === "male" ? "#16A34A" : "transparent",
                          color: gender === "male" ? "#FFFFFF" : "#475569",
                          boxShadow: gender === "male" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                      >
                        Male
                      </UnstyledButton>
                      <UnstyledButton
                        type="button"
                        onClick={() => {
                          setGender("female");
                          if (errors.gender) setErrors({ ...errors, gender: null });
                        }}
                        style={{
                          flex: 1,
                          textAlign: "center",
                          padding: "4px 12px",
                          borderRadius: "6px",
                          fontWeight: 600,
                          fontSize: "0.875rem",
                          backgroundColor: gender === "female" ? "#16A34A" : "transparent",
                          color: gender === "female" ? "#FFFFFF" : "#475569",
                          boxShadow: gender === "female" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
                          transition: "all 0.15s ease",
                        }}
                      >
                        Female
                      </UnstyledButton>
                    </Box>
                    {errors.gender && (
                      <Text size="xs" c="red" mt={4}>
                        {errors.gender}
                      </Text>
                    )}
                  </Box>

                  <TextInput
                    size="sm"
                    label="Age"
                    placeholder="18"
                    type="number"
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value);
                      if (errors.age) setErrors({ ...errors, age: null });
                    }}
                    error={errors.age}
                    required
                  />

                  <Divider my="xs" />

                  <Checkbox
                    size="sm"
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
                    label={
                      <Text size="sm">
                        I have read and agree to the{" "}
                        <Anchor
                          component="button"
                          type="button"
                          size="sm"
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
                    color="green"
                    size="sm"
                    fullWidth
                    mt="md"
                    loading={submitting}
                    disabled={!termsAccepted}
                  >
                    Submit Application
                  </Button>
                </Stack>
              </form>
              <Modal
                opened={termsOpen}
                onClose={() => setTermsOpen(false)}
                title={<Title order={4}>Reminder</Title>}
                styles={{
                  title: { width: '100%', textAlign: 'center' },
                }}
              >

                <Stack gap="md">
                  <Title order={4}>Terms and Conditions</Title>

                  <Text size="sm">
                    By accessing and using our website or services, you agree to follow these Terms and Conditions. You are responsible for using our services lawfully and appropriately. We reserve the right to update, modify, or discontinue our services when necessary. By continuing to use our services after changes are made, you agree to the updated terms.
                  </Text>



                  <Divider />

                  <Title order={4}>Privacy Policy</Title>

                  <Text size="sm">
                    We respect your privacy and are committed to protecting your personal information. We may collect information that you provide when using our website or services and use it to provide, maintain, and improve our services. We will take reasonable measures to protect your information and will not sell your personal information to third parties.
                  </Text>


                </Stack>
              </Modal>
            </Paper>
          )}
        </Container>
      </AppShell.Main>

      {/* Footer */}
      <AppShell.Footer pos="static">
        <Box bg="white" style={{ borderTop: "1px solid var(--mantine-color-gray-2)" }}>
          <Container size="lg" py={60}>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing={50}>
              <Stack gap="md">
                <Group>
                  <Box
                    component="span"
                    style={{
                      backgroundColor: "var(--mantine-color-green-filled)",
                      color: "white",
                      padding: "4px 8px",
                      borderRadius: "4px",
                      fontWeight: 800,
                    }}
                  >
                    J
                  </Box>
                  <Text fw={800} size="lg">JobPortal</Text>
                </Group>
                <Text size="sm" c="dimmed" lh={1.6}>
                  The world's leading job board for developers and creative professionals.
                  Connecting talent with opportunity since 2024.
                </Text>
              </Stack>

              <Stack gap="md" align="center">
                <Text fw={700} size="lg">Support</Text>
                <Stack gap="xs" align="center">
                  <Anchor component="button" size="sm" c="dimmed">Help Center</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Terms of Service</Anchor>
                  <Anchor component="button" size="sm" c="dimmed">Privacy Policy</Anchor>
                  <Text size="xs" c="dimmed" mt="md" ta="center">© 2026 JobPortal Inc. All rights reserved.</Text>
                </Stack>
              </Stack>
            </SimpleGrid>
          </Container>
        </Box>
      </AppShell.Footer>
    </AppShell>
  );
}

export default ApplyJob;