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
  ActionIcon
} from "@mantine/core";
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
        // Sort by createdAt descending, fallback to id descending to show newest first
        const sorted = [...data].sort((a, b) => {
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
                <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
                  {latestJobs.map((job) => {
                    const skillList = (job.skills && job.skills.length > 0
                      ? job.skills
                      : job.skillCategories || []
                    ).slice(0, 3);

                    return (
                      <Card
                        key={job.id}
                        className={classes.jobCard}
                        onClick={() => handleViewJob(job.id)}
                        style={{ cursor: "pointer", display: "flex", flexDirection: "column", justifyContent: "space-between" }}
                      >
                        <Box>
                          <Group justify="space-between" align="center" mb="xs">
                            <Badge className={classes.jobBadge}>{job.type || "Full-time"}</Badge>
                            {job.salaryType === "Negotiable" ? (
                              <Text size="xs" fw={700} c="dimmed">
                                Negotiable
                              </Text>
                            ) : job.salaryMin && job.salaryMax ? (
                              <Text size="xs" fw={700} c="dimmed">
                                ${job.salaryMin.toLocaleString()} - ${job.salaryMax.toLocaleString()}{" "}
                                {job.salaryType ? `(${job.salaryType})` : ""}
                              </Text>
                            ) : null}
                          </Group>

                          <Title order={4} className={classes.jobTitle}>
                            {job.title || "Untitled Position"}
                          </Title>

                          <Text
                            className={classes.jobCompany}
                            truncate="end"
                            title={`${job.company || "Company"}${job.location ? ` · ${job.location}` : ""}`}
                          >
                            {job.company || "Company"} {job.location ? `· ${job.location}` : ""}
                          </Text>

                          {skillList.length > 0 && (
                            <Group gap="xs" className={classes.jobSkills} mt="xs">
                              {skillList.map((skill) => (
                                <Text key={skill} className={classes.skillTag}>
                                  {skill}
                                </Text>
                              ))}
                            </Group>
                          )}
                        </Box>

                        <Group justify="flex-end" mt="md">
                          <Text size="xs" c="#16A34A" fw={700}>
                            View on job board →
                          </Text>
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
            <Box id="contact" className={classes.contactSection}>
              <Container size="xl">
                <Text className={classes.eyebrowDark}>SECTION04 · Get in touch</Text>
                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
                  <Stack gap="xs">
                    <Title order={2} className={classes.sectionTitle}>
                      Questions before you apply — or post?
                    </Title>
                    <Text className={classes.bodyText}>
                      Reach out and we'll get back to you within one business day.
                    </Text>
                    <Text className={classes.bodyText}>hello@yourjobportal.com</Text>
                    <Text className={classes.bodyText}>+95 000 000 000</Text>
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
          <AppShell.Footer pos="static" style={{ height: "auto" }}>
            <Box
              bg="white"
              style={{
                borderTop: "1px solid var(--mantine-color-gray-2)",
                alignSelf: "start",
              }}
            >
              <Container size="lg" py={60}>
                <Group justify="space-between" align="flex-start" wrap="wrap">
                  <Stack gap="md" maw={400}>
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
                    <Text fw={700}>Support</Text>
                    <Stack gap="xs" align="center">
                      <Anchor component="button" size="sm" c="dimmed">Help Center</Anchor>
                      <Anchor component="button" size="sm" c="dimmed">Terms of Service</Anchor>
                      <Anchor component="button" size="sm" c="dimmed">Privacy Policy</Anchor>
                      <Text size="xs" c="dimmed" mt="md" ta="center">© 2026 JobPortal Inc. All rights reserved.</Text>
                    </Stack>
                  </Stack>
                </Group>
              </Container>
            </Box>
          </AppShell.Footer>
        </AppShell>
        
  );
}