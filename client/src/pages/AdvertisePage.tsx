import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  AppShell,
  Container,
  Title,
  Text,
  Badge,
  TextInput,
  Textarea,
  Select,
  Button,
  Group,
  Stack,
  Box,
  Paper,
  SimpleGrid,
  Tooltip,
} from "@mantine/core";
import {
  IconBuilding,
  IconMail,
  IconPhone,
  IconWorld,
  IconSend,
  IconShieldCheck,
  IconCopy,
  IconCheck,
  IconPhoneCall,
  IconMapPin,
  IconInbox,
  IconBrandTelegram,
  IconBrandWhatsapp,
} from "@tabler/icons-react";
import { SiViber } from "@icons-pack/react-simple-icons";
import ClientSiteHeader from "../components/ClientSiteHeader";
import ClientSiteFooter from "../components/ClientSiteFooter";

const FALLBACK_COUNTRIES = [
  { value: "MM", label: "Myanmar" },
  { value: "JP", label: "Japan" },
  { value: "SG", label: "Singapore" },
  { value: "TH", label: "Thailand" },
  { value: "MY", label: "Malaysia" },
  { value: "VN", label: "Vietnam" },
  { value: "US", label: "United States" },
  { value: "GB", label: "United Kingdom" },
  { value: "AU", label: "Australia" },
  { value: "KR", label: "South Korea" },
];

export default function AdvertisePage() {
  const navigate = useNavigate();
  const [countries, setCountries] = useState<{ value: string; label: string }[]>(FALLBACK_COUNTRIES);
  const [copiedType, setCopiedType] = useState<string | null>(null);

  // Form State
  const [companyName, setCompanyName] = useState("");
  const [corporateEmail, setCorporateEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [countryLocation, setCountryLocation] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);

    fetch("http://localhost:5000/api/jobs/countries")
      .then((res) => {
        if (!res.ok) throw new Error("Network response was not ok");
        return res.json();
      })
      .then((data: Array<{ code: string; name: string }>) => {
        if (Array.isArray(data) && data.length > 0) {
          const list = data.map((c) => ({ value: c.code, label: c.name }));
          setCountries(list);
        }
      })
      .catch((err) => {
        console.warn("Using fallback countries:", err);
      });
  }, []);

  const handleCopy = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => {
      setCopiedType(null);
    }, 2000);
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!companyName.trim()) {
      errs.companyName = "Company name is required";
    }
    if (!corporateEmail.trim()) {
      errs.corporateEmail = "Official corporate email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(corporateEmail)) {
      errs.corporateEmail = "Please enter a valid email address";
    }
    if (!phoneNumber.trim()) {
      errs.phoneNumber = "Phone number is required";
    }
    if (!countryLocation) {
      errs.countryLocation = "Country / location is required";
    }
    if (!message.trim()) {
      errs.message = "Please provide your requirements or message";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    // Simulate API submission
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
      setCompanyName("");
      setCorporateEmail("");
      setPhoneNumber("");
      setCountryLocation(null);
      setMessage("");
      setErrors({});
    }, 600);
  };

  return (
    <AppShell header={{ height: 60 }} footer={{ height: "auto" }}>
      <ClientSiteHeader
        showBackButton={true}
        onBack={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate("/home");
          }
        }}
      />

      <AppShell.Main style={{ backgroundColor: "#F8FAFC", minHeight: "100vh" }}>
        <Container size={920} py={{ base: 36, md: 56 }}>
          <Stack gap={40}>
            {/* ============================================================ */}
            {/* 1. HERO / INTRO SECTION                                      */}
            {/* ============================================================ */}
            <Box>
              <Badge
                variant="outline"
                size="md"
                radius="xl"
                style={{
                  backgroundColor: "#DCFCE7",
                  color: "#15803D",
                  border: "1px solid #86EFAC",
                  fontWeight: 700,
                  letterSpacing: "0.5px",
                  textTransform: "uppercase",
                  padding: "6px 14px",
                  height: "auto",
                }}
                mb="md"
              >
                PARTNER WITH JKT
              </Badge>

              <Title
                order={1}
                style={{
                  fontSize: "clamp(1.85rem, 3.5vw, 2.45rem)",
                  fontWeight: 800,
                  color: "#0F172A",
                  lineHeight: 1.25,
                  letterSpacing: "-0.025em",
                }}
                mb="md"
              >
                Advertise Your Open Positions & Partner Directly with JKT
              </Title>

              <Text
                style={{
                  fontSize: "1.05rem",
                  color: "#475569",
                  lineHeight: 1.7,
                }}
                mb="sm"
              >
                Partnering with JKT allows you to rapidly and accurately recruit
                skilled talent tailored to your business needs. From leading
                domestic Myanmar enterprises to international organizations across
                Japan, Asia-Pacific, and global markets, you can directly
                advertise your career opportunities.
              </Text>

              <Text
                style={{
                  fontSize: "1.05rem",
                  color: "#475569",
                  lineHeight: 1.7,
                }}
              >
                For detailed recruitment inquiries, please contact us directly via
                the telephone hotlines and email addresses listed below, or submit
                your job requirements immediately using the inquiry form.
              </Text>
            </Box>

            {/* ============================================================ */}
            {/* 2. DIRECT CORPORATE CONTACTS & INSTANT MESSAGING             */}
            {/* ============================================================ */}
            <Box>
              <Group gap="xs" align="center" mb="md">
                <IconPhoneCall size={22} color="#16A34A" />
                <Title order={3} size="h4" fw={700} c="#1E293B">
                  Direct Corporate Contacts
                </Title>
              </Group>

              <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                {/* Telephone Card */}
                <Paper
                  withBorder
                  p="lg"
                  radius="md"
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    transition: "all 0.2s ease",
                  }}
                >
                  <Box>
                    <Group justify="space-between" align="flex-start" mb="sm">
                      <Box
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 8,
                          backgroundColor: "#E0F2FE",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#0284C7",
                        }}
                      >
                        <IconPhone size={20} />
                      </Box>
                      <Tooltip
                        label={copiedType === "phone" ? "Copied!" : "Copy primary phone"}
                        withArrow
                      >
                        <Button
                          variant="subtle"
                          color="gray"
                          size="xs"
                          px={8}
                          h={26}
                          leftSection={
                            copiedType === "phone" ? (
                              <IconCheck size={14} color="#16A34A" />
                            ) : (
                              <IconCopy size={14} />
                            )
                          }
                          onClick={() => handleCopy("+95 9 777 888 123", "phone")}
                        >
                          <Text size="xs" fw={600} c={copiedType === "phone" ? "#16A34A" : "#64748B"}>
                            {copiedType === "phone" ? "Copied" : "Copy"}
                          </Text>
                        </Button>
                      </Tooltip>
                    </Group>

                    <Text size="xs" fw={700} c="#64748B" style={{ letterSpacing: "0.5px" }} mb={4}>
                      TELEPHONE / HOTLINES
                    </Text>

                    <Text
                      component="a"
                      href="tel:+959777888123"
                      fw={700}
                      size="sm"
                      c="#0F172A"
                      style={{ textDecoration: "none", display: "block" }}
                    >
                      +95 9 777 888 123
                    </Text>
                  </Box>
                </Paper>

                {/* Email Card */}
                <Paper
                  withBorder
                  p="lg"
                  radius="md"
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    transition: "all 0.2s ease",
                  }}
                >
                  <Box>
                    <Group justify="space-between" align="flex-start" mb="sm">
                      <Box
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 8,
                          backgroundColor: "#DCFCE7",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#16A34A",
                        }}
                      >
                        <IconMail size={20} />
                      </Box>
                      <Tooltip
                        label={copiedType === "email" ? "Copied!" : "Copy email"}
                        withArrow
                      >
                        <Button
                          variant="subtle"
                          color="gray"
                          size="xs"
                          px={8}
                          h={26}
                          leftSection={
                            copiedType === "email" ? (
                              <IconCheck size={14} color="#16A34A" />
                            ) : (
                              <IconCopy size={14} />
                            )
                          }
                          onClick={() => handleCopy("corporate@jkt-myanmar.com", "email")}
                        >
                          <Text size="xs" fw={600} c={copiedType === "email" ? "#16A34A" : "#64748B"}>
                            {copiedType === "email" ? "Copied" : "Copy"}
                          </Text>
                        </Button>
                      </Tooltip>
                    </Group>

                    <Text size="xs" fw={700} c="#64748B" style={{ letterSpacing: "0.5px" }} mb={4}>
                      RECRUITMENT & PARTNERSHIP EMAIL
                    </Text>

                    <Text
                      component="a"
                      href="mailto:corporate@jkt-myanmar.com"
                      fw={700}
                      size="sm"
                      c="#0F172A"
                      style={{ textDecoration: "none", display: "block" }}
                    >
                      corporate@jkt-myanmar.com
                    </Text>
                  </Box>
                </Paper>

                {/* Head Office Address Card */}
                <Paper
                  withBorder
                  p="lg"
                  radius="md"
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    transition: "all 0.2s ease",
                  }}
                >
                  <Box>
                    <Group justify="space-between" align="flex-start" mb="sm">
                      <Box
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 8,
                          backgroundColor: "#FEE2E2",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#EF4444",
                        }}
                      >
                        <IconMapPin size={20} />
                      </Box>
                    </Group>

                    <Text size="xs" fw={700} c="#64748B" style={{ letterSpacing: "0.5px" }} mb={4}>
                      HEAD OFFICE ADDRESS
                    </Text>

                    <Text fw={700} size="sm" c="#0F172A">
                      JKT Tower, Hledan / Kamayut Township
                    </Text>

                    <Text size="xs" c="#64748B" mt={2}>
                      Yangon Region, Myanmar (Burma)
                    </Text>
                  </Box>
                </Paper>
              </SimpleGrid>

              {/* Instant Direct Messaging */}
              <Box mt="lg">
                <Text size="xs" fw={700} c="#64748B" style={{ letterSpacing: "0.5px" }} mb="xs">
                  INSTANT DIRECT MESSAGING
                </Text>
                <Group gap="sm" wrap="wrap">
                  <Button
                    component="a"
                    href="https://t.me/jktdigitalinstitute"
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="outline"
                    radius="md"
                    size="sm"
                    style={{
                      borderColor: "#38BDF8",
                      backgroundColor: "#F0F9FF",
                      color: "#0369A1",
                      fontWeight: 600,
                    }}
                    leftSection={<IconBrandTelegram size={18} color="#0284C7" />}
                  >
                    Telegram Desk
                  </Button>

                  <Button
                    component="a"
                    href="viber://chat?number=%2B959789123456"
                    variant="outline"
                    radius="md"
                    size="sm"
                    style={{
                      borderColor: "#C084FC",
                      backgroundColor: "#FAF5FF",
                      color: "#7E22CE",
                      fontWeight: 600,
                    }}
                    leftSection={<SiViber size={16} color="#7E22CE" />}
                  >
                    Viber Line
                  </Button>

                  <Button
                    component="a"
                    href="https://wa.me/959777888123"
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="outline"
                    radius="md"
                    size="sm"
                    style={{
                      borderColor: "#86EFAC",
                      backgroundColor: "#F0FDF4",
                      color: "#15803D",
                      fontWeight: 600,
                    }}
                    leftSection={<IconBrandWhatsapp size={18} color="#16A34A" />}
                  >
                    WhatsApp Business
                  </Button>
                </Group>
              </Box>
            </Box>

            {/* ============================================================ */}
            {/* 3. INQUIRY & REQUIREMENTS FORM CARD                          */}
            {/* ============================================================ */}
            <Paper
              withBorder
              radius="lg"
              p={{ base: "xl", sm: 36 }}
              style={{
                backgroundColor: "#FFFFFF",
                borderColor: "#E2E8F0",
                boxShadow: "0 10px 30px -5px rgba(0, 0, 0, 0.05), 0 4px 6px -2px rgba(0, 0, 0, 0.02)",
              }}
            >
              {submitted ? (
                <Stack align="center" gap="md" py={32}>
                  <Box
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: "50%",
                      backgroundColor: "#DCFCE7",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#16A34A",
                    }}
                  >
                    <IconCheck size={36} stroke={2.5} />
                  </Box>
                  <Title order={2} size="h3" ta="center" c="#0F172A">
                    Inquiry Submitted Successfully
                  </Title>
                  <Text size="sm" c="#64748B" ta="center" maw={520}>
                    Thank you for reaching out to JKT Corporate Placement! Our dedicated talent
                    coordinators will review your requirements and respond promptly within 24 hours.
                  </Text>
                  <Button
                    color="green"
                    variant="light"
                    mt="md"
                    onClick={() => setSubmitted(false)}
                    style={{
                      backgroundColor: "#DCFCE7",
                      color: "#15803D",
                      fontWeight: 600,
                    }}
                  >
                    Submit Another Inquiry
                  </Button>
                </Stack>
              ) : (
                <form onSubmit={handleSubmit} noValidate>
                  {/* Form Card Header */}
                  <Group justify="space-between" align="flex-start" gap="sm" mb="xs" wrap="wrap">
                    <Title
                      order={2}
                      style={{
                        fontSize: "clamp(1.25rem, 2.5vw, 1.55rem)",
                        fontWeight: 700,
                        color: "#0F172A",
                        letterSpacing: "-0.01em",
                      }}
                    >
                      Submit Your Inquiry & Requirements
                    </Title>

                    {/* Badge: Light Green as requested */}
                    <Badge
                      variant="outline"
                      size="md"
                      radius="md"
                      leftSection={<IconInbox size={14} />}
                      style={{
                        backgroundColor: "#DCFCE7",
                        color: "#15803D",
                        border: "1px solid #86EFAC",
                        fontWeight: 600,
                        textTransform: "none",
                        padding: "6px 12px",
                        height: "auto",
                      }}
                    >
                      Direct Response Desk
                    </Badge>
                  </Group>

                  <Text size="sm" c="#64748B" mb="xl" style={{ lineHeight: 1.6 }}>
                    If you prefer not to contact us directly by phone and would like our recruitment
                    desk to answer your questions or review your talent requirements, please send your
                    message below. We will reply promptly.
                  </Text>

                  <Stack gap="lg">
                    {/* Company Name */}
                    <TextInput
                      label={
                        <Text component="span" size="xs" fw={700} c="#334155">
                          COMPANY NAME <span style={{ color: "#EF4444" }}>*</span>
                        </Text>
                      }
                      placeholder="e.g. Asia Tech Global / ABC Co., Ltd."
                      leftSection={<IconBuilding size={18} color="#94A3B8" />}
                      radius="md"
                      size="md"
                      value={companyName}
                      onChange={(e) => {
                        setCompanyName(e.currentTarget.value);
                        if (errors.companyName) setErrors({ ...errors, companyName: "" });
                      }}
                      error={errors.companyName}
                    />

                    {/* Email and Phone */}
                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                      <TextInput
                        label={
                          <Text component="span" size="xs" fw={700} c="#334155">
                            OFFICIAL CORPORATE EMAIL <span style={{ color: "#EF4444" }}>*</span>
                          </Text>
                        }
                        placeholder="hr@company.com"
                        leftSection={<IconMail size={18} color="#94A3B8" />}
                        radius="md"
                        size="md"
                        type="email"
                        value={corporateEmail}
                        onChange={(e) => {
                          setCorporateEmail(e.currentTarget.value);
                          if (errors.corporateEmail) setErrors({ ...errors, corporateEmail: "" });
                        }}
                        error={errors.corporateEmail}
                      />

                      <TextInput
                        label={
                          <Text component="span" size="xs" fw={700} c="#334155">
                            PHONE NUMBER <span style={{ color: "#EF4444" }}>*</span>
                          </Text>
                        }
                        placeholder="+95 9... or +81..."
                        leftSection={<IconPhone size={18} color="#94A3B8" />}
                        radius="md"
                        size="md"
                        value={phoneNumber}
                        onChange={(e) => {
                          setPhoneNumber(e.currentTarget.value);
                          if (errors.phoneNumber) setErrors({ ...errors, phoneNumber: "" });
                        }}
                        error={errors.phoneNumber}
                      />
                    </SimpleGrid>

                    {/* Country / Location */}
                    <Select
                      label={
                        <Text component="span" size="xs" fw={700} c="#334155">
                          COUNTRY / LOCATION <span style={{ color: "#EF4444" }}>*</span>
                        </Text>
                      }
                      placeholder="Select country / region"
                      leftSection={<IconWorld size={18} color="#94A3B8" />}
                      data={countries}
                      value={countryLocation}
                      onChange={(val) => {
                        setCountryLocation(val);
                        if (errors.countryLocation) setErrors({ ...errors, countryLocation: "" });
                      }}
                      searchable
                      clearable
                      radius="md"
                      size="md"
                      error={errors.countryLocation}
                      nothingFoundMessage="No matching country found"
                    />

                    {/* Additional Requirements / Messages */}
                    <Box>
                      <Textarea
                        label={
                          <Text component="span" size="xs" fw={700} c="#334155">
                            ADDITIONAL REQUIREMENTS / MESSAGES <span style={{ color: "#EF4444" }}>*</span>
                          </Text>
                        }
                        placeholder="Write your questions, target vacancies, candidate qualifications, or any details you would like JKT to answer and discuss..."
                        radius="md"
                        size="md"
                        minRows={4}
                        maxRows={8}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.currentTarget.value);
                          if (errors.message) setErrors({ ...errors, message: "" });
                        }}
                        error={errors.message}
                      />
                      <Text size="xs" c="#94A3B8" mt={6}>
                        Please specify your inquiries or job requirements so our coordinators can provide an accurate reply.
                      </Text>
                    </Box>

                    {/* Submit Button: GREEN as requested */}
                    <Button
                      type="submit"
                      fullWidth
                      size="lg"
                      radius="md"
                      loading={isSubmitting}
                      leftSection={<IconSend size={20} />}
                      style={{
                        backgroundColor: "#16A34A",
                        color: "#FFFFFF",
                        fontWeight: 700,
                        fontSize: "1rem",
                        height: 50,
                        boxShadow: "0 4px 14px rgba(22, 163, 74, 0.35)",
                        transition: "all 0.2s ease",
                      }}
                    >
                      Send Message & Inquiries
                    </Button>

                    {/* Security Notice */}
                    <Group justify="center" gap={6} align="center" mt={-4}>
                      <IconShieldCheck size={16} color="#64748B" />
                      <Text size="xs" c="#64748B">
                        Your details are securely transmitted to the JKT Corporate Placement Team. No spam.
                      </Text>
                    </Group>
                  </Stack>
                </form>
              )}
            </Paper>
          </Stack>
        </Container>
      </AppShell.Main>

      <ClientSiteFooter />
    </AppShell>
  );
}
