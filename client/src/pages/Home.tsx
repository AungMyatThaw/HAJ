import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  AppShell,
  Anchor,
  Container,
  Title,
  Text,
  Button,
  SimpleGrid,
  Card,
  Badge,
  TextInput,
  Textarea,
  Group,
  Stack,
  Box,
  ActionIcon,
  Avatar,
  Divider,
} from "@mantine/core";
import { IconMapPin, IconCash, IconCalendar } from "@tabler/icons-react";
import { getCurrentAdmin } from "../utils/auth";
import ClientSiteHeader from "../components/ClientSiteHeader";
import { getJobs } from "../services/jobService";
import type { JobListItem } from "../types/job";
import classes from "./Home.module.css";
import {
  SiFacebook,
  SiTiktok,
  SiViber,
} from "@icons-pack/react-simple-icons";
import ClientSiteFooter from "../components/ClientSiteFooter"
const SERVICES = [
  {
    code: "01",
    title: "For job seekers",
    body: "Search openings by skill, location, and employment type, and apply straight from the listing.",
  },
  {
    code: "02",
    title: "For employers",
    body: "Post a role, manage applicants, and shortlist candidates from one admin dashboard.",
  },
  {
    code: "03",
    title: "Skill matching",
    body: "Every listing is tagged by skill set, so candidates and roles find each other faster.",
  },
  {
    code: "04",
    title: "Application tracking",
    body: "Emplyors can track which application uploaded at what time",
  },
];

function cleanLocation(location?: string | null, company?: string | null) {
  if (!location) return "N/A";
  let result = location.replace(/^Branch \d+,\s*/i, "");
  if (company && result.toLowerCase().startsWith(company.toLowerCase() + ", ")) {
    result = result.slice(company.length + 2);
  }
  return result;
}

const typeColors: Record<string, string> = {
  "Full-time": "green",
  "Part-time": "blue",
  "Contract": "orange",
  "Internship": "grape",
  "Freelance": "teal",
};

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const [latestJobs, setLatestJobs] = useState<JobListItem[]>([]);
  const [totalOpenPositions, setTotalOpenPositions] = useState<number | null>(null);
  const [loadingJobs, setLoadingJobs] = useState<boolean>(true);

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      });
    }
  }, [location.hash]);

  useEffect(() => {
    setLoadingJobs(true);
    getJobs()
      .then((data) => {
        setTotalOpenPositions(data.length);
        // Sort by startDate descending (same as Jobs page), fallback to createdAt then id
        const sorted = [...data].sort((a, b) => {
          const startA = a.startDate ? new Date(a.startDate).getTime() : 0;
          const startB = b.startDate ? new Date(b.startDate).getTime() : 0;
          if (startB !== startA) return startB - startA;
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          if (timeB !== timeA) return timeB - timeA;
          return Number(b.id) - Number(a.id);
        });
        // Limit to 6 latest jobs
        setLatestJobs(sorted.slice(0, 6));
      })
      .catch((err) => {
        console.error("Failed to fetch latest jobs:", err);
      })
      .finally(() => {
        setLoadingJobs(false);
      });
  }, []);

  const handleBrowseJobs = () => navigate("/");

  const handlePostJob = () => {
    // Gate behind admin session; send unauthenticated users to login first
    const admin = getCurrentAdmin();
    navigate(admin ? "/admin/jobs/create" : "/admin/login");
  };

  const handleViewJob = (id: number | string) => navigate(`/?jobId=${id}`);

  return (
    <AppShell
      header={{ height: 60 }}
      footer={{ height: "auto" }}
      padding="md"
              style={{ minHeight: 'auto'}}
              styles={(theme) => ({
                root: {
                  minHeight: 'auto',
                },
                main: {
                  backgroundColor: theme.colors.gray[0],
                },
              })}
            > 
          <ClientSiteHeader />
          <Box className={classes.page}>
            {/* Hero */}
            <Box id="hero" className={classes.hero}>
              <Container size="lg" className={classes.heroInner}>
                <Text className={classes.eyebrow}>
                  SECTION-00 · Open positions: {totalOpenPositions !== null ? totalOpenPositions : 67} · {" "}
                  {new Date().toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </Text>
                <Title className={classes.heroTitle}>
                  Find the role that hires you back.
                </Title>
                <Text className={classes.heroSubtitle}>
                  A job board built for people who'd rather scan a clean list of
                  real openings than scroll an endless feed.
                </Text>
                <Group className={classes.heroActions}>
                  <Button size="md" className={classes.primaryBtn} onClick={() => navigate("/")}>
                    Browse jobs
                  </Button>

                </Group>
              </Container>
            </Box>

            {/* About us */}
            <Container id="about" size="lg" className={classes.section}>
              <Text className={classes.eyebrowDark}>SECTION01 · Who we are</Text>
              <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl" className={classes.aboutGrid}>
                <Title order={2} className={classes.sectionTitle}>
                  We keep the job board honest.
                </Title>
                <Stack gap="sm">
                  <Text className={classes.bodyText}>
                    We started this board because most listings go slient the day
                    they're posted. Every role here is verified against the
                    employer's own posting, so what you see is what's still open.
                  </Text>
                  <Text className={classes.bodyText}>
                    Employers get a straightforward admin panel to post, edit, and
                    close roles — no complicated hiring suite required.
                  </Text>
                </Stack>
              </SimpleGrid>
              <Box className={classes.servicesSection}>
                <Container size="lg">
                  <Text className={classes.eyebrowDark}>SECTION02 · What you get</Text>
                  <Title order={2} className={classes.sectionTitle}>
                    Built for both sides of the listing.
                  </Title>
                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" className={classes.servicesGrid}>
                    {SERVICES.map((service) => (
                      <Card key={service.code} className={classes.serviceCard}>
                        <Text className={classes.serviceCode}>{service.code}</Text>
                        <Title order={3} className={classes.serviceTitle}>
                          {service.title}
                        </Title>
                        <Text className={classes.serviceBody}>{service.body}</Text>
                      </Card>
                    ))}
                  </SimpleGrid>
                </Container>
              </Box>
            </Container>

            {/* Services */}


            {/* Latest job posts */}
            <Container id="jobs" size="lg" className={classes.section}>
              <Group justify="space-between" align="flex-end" className={classes.jobsHeader}>
                <Box>
                  <Text className={classes.eyebrowDark}>SECTION03 · Fresh off the board</Text>
                  <Title order={2} className={classes.sectionTitle}>
                    Latest job posts
                  </Title>
                </Box>
                <Button variant="subtle" className={classes.textBtn} onClick={() => navigate("/")}>
                  View all jobs →
                </Button>
              </Group>

              {loadingJobs ? (
                <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <Card key={i} className={classes.jobCard} style={{ minHeight: 180 }}>
                      <Text size="sm" c="dimmed">Loading position...</Text>
                    </Card>
                  ))}
                </SimpleGrid>
              ) : latestJobs.length > 0 ? (
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
                  {latestJobs.map((job) => {
                    return (
                      <Card
                        key={job.id}
                        id={`home-job-card-${job.id}`}
                        shadow="sm"
                        radius="md"
                        withBorder
                        className="card-white"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          height: "100%",
                          transition: "transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease",
                          cursor: "pointer",
                        }}
                        onClick={() => handleViewJob(job.id)}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = "translateY(-5px)";
                          e.currentTarget.style.boxShadow = "var(--mantine-shadow-md)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = "none";
                          e.currentTarget.style.boxShadow = "var(--mantine-shadow-sm)";
                        }}
                      >
                        <Box style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                          <Group justify="space-between" align="flex-start" wrap="nowrap" mb="sm">
                            <Stack gap={4}>
                              <Title order={3} size="h3">
                                {job.title}
                              </Title>
                              <Text size="md" c="#16A34A" fw={700}>
                                {job.company
                                  ? job.company.charAt(0).toUpperCase() + job.company.slice(1).toLowerCase()
                                  : "Company Name"}
                              </Text>
                            </Stack>

                            <Avatar
                              src={job.logo || undefined}
                              name={job.company || undefined}
                              color="initials"
                              allowedInitialsColors={["blue"]}
                              alt={job.company || "Company Logo"}
                              radius="md"
                              size="lg"
                            >
                              {(job.company || "CO").slice(0, 2).toUpperCase()}
                            </Avatar>
                          </Group>

                          <Group mb="md">
                            <Badge
                              color={typeColors[job.type ?? ""] ?? "gray"}
                              variant="light"
                              radius="sm"
                              style={{ textTransform: "none" }}
                            >
                              {job.type
                                ? job.type.charAt(0).toUpperCase() + job.type.slice(1).toLowerCase()
                                : "Not specified"}
                            </Badge>
                          </Group>

                          <Divider mb="md" variant="dashed" />

                          <Stack gap="xs" mb="xl">
                            <Group gap="xs" wrap="nowrap" style={{ overflow: "hidden", minWidth: 0 }}>
                              <IconMapPin size={16} color="var(--mantine-color-dimmed)" style={{ flexShrink: 0 }} />
                              <Text
                                size="sm"
                                className="text-body"
                                truncate="end"
                                title={cleanLocation(job.location || undefined)}
                                style={{
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  flex: 1,
                                  minWidth: 0,
                                }}
                              >
                                {cleanLocation(job.location, job.company)}
                              </Text>
                            </Group>

                            <Group gap="xs">
                              <IconCash size={16} color="var(--mantine-color-dark-4)" />
                              {job.salaryType === "Negotiable" ? (
                                <Text size="sm" fw={600} className="text-heading-primary">
                                  Negotiable
                                </Text>
                              ) : (
                                <>
                                  <Text size="sm" fw={600} className="text-heading-primary">
                                    {job.salaryMin !== null && job.salaryMin !== undefined ? job.salaryMin.toLocaleString() : "N/A"} {job.currency || "MMK"} - {job.salaryMax !== null && job.salaryMax !== undefined ? job.salaryMax.toLocaleString() : "N/A"} {job.currency || "MMK"}
                                  </Text>
                                  {job.salaryType && (
                                    <Text size="xs" className="text-dimmed">
                                      ({job.salaryType})
                                    </Text>
                                  )}
                                </>
                              )}
                            </Group>

                            <Group gap="xs">
                              <IconCalendar size={16} color="var(--mantine-color-dark-4)" />
                              <Text size="sm" fw={600} className="text-heading-primary">
                                {job.startDate && job.endDate
                                  ? `${new Date(job.startDate).toLocaleDateString()} - ${new Date(job.endDate).toLocaleDateString()}`
                                  : job.endDate
                                  ? `Deadline: ${new Date(job.endDate).toLocaleDateString()}`
                                  : "Duration not specified"}
                              </Text>
                            </Group>
                          </Stack>
                        </Box>

                        <Group justify="flex-end" mt="auto" pt="sm">
                          <Anchor
                            component="button"
                            type="button"
                            size="sm"
                            c="#16A34A"
                            fw={700}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                              textDecoration: "none",
                              cursor: "pointer",
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleViewJob(job.id);
                            }}
                          >
                            View on job board →
                          </Anchor>
                        </Group>
                      </Card>
                    );
                  })}
                </SimpleGrid>
              ) : (
                <Text size="sm" c="dimmed" ta="center" py="xl">
                  No active job postings available at the moment.
                </Text>
              )}
            </Container>

            {/* Contact us */}
            <Box
              id="contact"
              className={classes.contactSection}
              style={{
                minHeight: "100vh",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Container size="xl">
                <Text className={classes.eyebrowDark}>
                  SECTION04 · Get in touch
                </Text>

                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
                  <Stack gap="xs" align="center" ta="center">
                    <Title order={2} className={classes.sectionTitle}>
                      Questions before you apply — or post?
                    </Title>

                    <Text className={classes.bodyText}>
                      Reach out and we'll get back to you within one business day.
                    </Text>

                    <Text className={classes.bodyText}>
                      hello@yourjobportal.com
                    </Text>

                    <Text className={classes.bodyText}>
                      +95 000 000 000
                    </Text>
                  </Stack>
                  <Card className={classes.contactCard}>
                    <Stack gap="md">
                      <iframe
                        src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3640.3184152607596!2d96.13519257493377!3d16.808960883982913!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x30c1ebf9ab6d4faf%3A0x9d30c147ffa1904e!2sJKT%20Digital%20Institute!5e1!3m2!1sen!2smm!4v1788161607011!5m2!1sen!2smm"
                        width="100%"
                        height="400"
                        style={{
                          border: 0,
                          borderRadius: "10px",
                        }}
                        loading="lazy"
                        allowFullScreen
                        referrerPolicy="no-referrer-when-downgrade"
                        title="Company location"
                      />

                      <Group justify="center" gap="lg">
                        <ActionIcon
                          component="a"
                          href="https://facebook.com/yourpage"
                          target="_blank"
                          rel="noopener noreferrer"
                          variant="subtle"
                          size="lg"
                          aria-label="Facebook"
                        >
                          <SiFacebook size={22} />
                        </ActionIcon>

                        <ActionIcon
                          component="a"
                          href="https://tiktok.com/@youraccount"
                          target="_blank"
                          rel="noopener noreferrer"
                          variant="subtle"
                          size="lg"
                          aria-label="TikTok"
                        >
                          <SiTiktok size={22} />
                        </ActionIcon>

                        <ActionIcon
                          component="a"
                          href="viber://chat?number=%2B95000000000"
                          variant="subtle"
                          size="lg"
                          aria-label="Viber"
                        >
                          <SiViber size={22} />
                        </ActionIcon>
                      </Group>
                    </Stack>
                  </Card>
                </SimpleGrid>
              </Container>
            </Box>
          </Box>
          {/* Footer */}
          <ClientSiteFooter />
        </AppShell>
        
  );
}