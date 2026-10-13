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
  Tooltip,
} from "@mantine/core";
import {
  IconMapPin,
  IconCash,
  IconCalendar,
  IconHeart,
  IconUsers,
  IconWorld,
  IconSchool,
  IconCheck,
  IconPhone,
  IconMail,
  IconCopy,
  IconTarget,
  IconArrowsLeftRight,
  IconPlus,
  IconMinus,
  IconChevronDown,
  IconChevronUp,
  IconArrowUp,
} from "@tabler/icons-react";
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
import ClientSiteFooter from "../components/ClientSiteFooter";

const WHY_CHOOSE = [
  {
    icon: IconHeart,
    title: "Healthy Environment",
    body: "Warm, supportive workplace prioritizing your well-being.",
  },
  {
    icon: IconUsers,
    title: "Mentorship",
    body: "Direct coaching from experienced senior members.",
  },
  {
    icon: IconWorld,
    title: "International Exposure",
    body: "Work directly with Japanese teams and clients.",
  },
  {
    icon: IconSchool,
    title: "Integrated Learning",
    body: "Improve tech & Japanese language skills in one place.",
  },
];

const ECOSYSTEM_CARDS = [
  {
    title: "Japanese Language School",
    image: "/images/japan.svg",
    body: "In-house training to ensure candidates meet JLPT requirements (N5 to N1).",
  },
  {
    title: "IT Training Center",
    image: "/images/IT.svg",
    body: "Practical, on-the-job training simulating real work environments.",
  },
  {
    title: "Overseas Employment",
    image: "/images/oversea.svg",
    body: "Direct placement pathways with verified partner companies globally, providing full visa processing, career matching, and relocation support.",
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

const FAQS = [
  {
    question: "Do I need to create an account or log in to apply for a job?",
    answer:
      "No, there is no need to register or log in. You can freely browse all job listings and apply directly. Just find the job you like, enter your contact information, upload your resume (CV), and submit immediately.",
  },
  {
    question: "How do I apply for a job on JKT?",
    answer:
      "Applying is quick and simple: browse our job board, click on any position to view the details, click 'Apply', fill in your basic details with your resume attached, and submit. Our recruitment team will review your application and contact you directly if shortlisted.",
  },
  {
    question: "What kinds of jobs can I apply for through JKT?",
    answer:
      "We offer career opportunities across leading enterprises in Myanmar as well as international placements (primarily in Japan and the Asia-Pacific region). Roles span software development, cloud and IT operations, technical engineering, as well as managerial and executive positions.",
  },
  {
    question: "What happens after I submit my application?",
    answer:
      "Our hiring team screens your application against the job requirements. If your qualifications are a match, our recruiters will contact you via phone or email to schedule an initial interview and guide you through the next hiring stages.",
  },
  {
    question: "How can employers post jobs or hire talent through JKT?",
    answer:
      "Employers can connect with our Direct Team by phone, Viber, WhatsApp, or email (partnerships@jkt-careers.com). We help you advertise open positions and match your company with pre-vetted, qualified candidates in Myanmar and abroad.",
  },
];

const SECTION_IDS = [
  "hero",
  "about",
  "ecosystem",
  "career",
  "collaboration",
  "employer",
  "faq",
  "jobs",
  "contact",
];

export default function Home() {
  const navigate = useNavigate();
  const location = useLocation();
  const [latestJobs, setLatestJobs] = useState<JobListItem[]>([]);
  const [, setTotalOpenPositions] = useState<number | null>(null);
  const [loadingJobs, setLoadingJobs] = useState<boolean>(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrollNavState, setScrollNavState] = useState<"top" | "middle" | "bottom">("top");

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const windowHeight = window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;

      const aboutEl = document.getElementById("about");
      const contactEl = document.getElementById("contact");

      const aboutTop = aboutEl ? Math.max(0, aboutEl.offsetTop - 120) : 500;
      const contactTop = contactEl ? Math.max(0, contactEl.offsetTop - 120) : docHeight - 700;

      // Reached Contact Us section: show only go to top
      if (scrollY >= contactTop || scrollY + windowHeight >= docHeight - 60) {
        setScrollNavState("bottom");
      }
      // Reached Why Choose JKT section (and middle sections): show both up and down
      else if (scrollY >= aboutTop) {
        setScrollNavState("middle");
      }
      // At hero / before reaching Why Choose JKT: show only scroll down
      else {
        setScrollNavState("top");
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const getSectionPositions = () => {
    return SECTION_IDS.map((id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      return Math.max(0, el.offsetTop - 65);
    }).filter((pos): pos is number => pos !== null);
  };

  const handleScrollDown = () => {
    const positions = getSectionPositions();
    const currentY = window.scrollY;
    // Find the next section strictly below current scroll position
    const nextPos = positions.find((pos) => pos > currentY + 25);
    if (nextPos !== undefined) {
      window.scrollTo({ top: nextPos, behavior: "smooth" });
    } else {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
    }
  };

  const handleScrollUp = () => {
    const positions = getSectionPositions();
    const currentY = window.scrollY;
    // Find the previous section strictly above current scroll position
    const prevPositions = positions.filter((pos) => pos < currentY - 25);
    if (prevPositions.length > 0) {
      const prevPos = prevPositions[prevPositions.length - 1];
      window.scrollTo({ top: prevPos, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => {
      setCopiedField(null);
    }, 2000);
  };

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
                <Title order={1} className={classes.heroTitle} aria-label="Find Your Next Opportunity">
                  <span className={classes.heroTitleTop}>Find Your Next</span>
                  <span className={classes.heroTitleMain}>
                    <img
                      src="/images/glass.png"
                      alt=""
                      aria-hidden="true"
                      className={classes.heroGlass}
                    />
                    <span>pportunity</span>
                  </span>
                </Title>
                <Text className={classes.heroSubtitle}>
                  Explore job opportunities and{" "}
                  <span className={classes.heroMark}>find a role</span> that matches
                  <br />
                  your <span className={classes.heroUnderline}>skills and goals.</span>
                </Text>
              </Container>

              <Box className={classes.heroArt}>
                <img
                  src="/images/job-background.svg"
                  alt="Hand submitting a resume from a laptop, with job location pins on a world map"
                  className={classes.heroArtImg}
                />
              </Box>
            </Box>

            {/* About us / Why Choose JKT */}
            <Box id="about" className={classes.aboutSection}>
              <Container size="lg" className={classes.section}>
                <Box className={classes.whyChoose}>
                  <Title order={2} className={classes.whyTitle}>
                    Why Choose JKT?
                  </Title>
                  <Text className={classes.whyIntro}>
                    We don't just offer jobs; we offer a pathway to success in the
                    international IT industry. Here is what makes working with us unique.
                  </Text>
                  <Stack component="ul" gap="lg" className={classes.whyList}>
                    {WHY_CHOOSE.map(({ icon: Icon, title, body }) => (
                      <Box component="li" key={title} className={classes.whyItem}>
                        <Box className={classes.whyIcon} aria-hidden="true">
                          <Icon size={18} stroke={2} />
                        </Box>
                        <Box>
                          <Text className={classes.whyItemTitle}>{title}</Text>
                          <Text className={classes.whyItemBody}>{body}</Text>
                        </Box>
                      </Box>
                    ))}
                  </Stack>
                </Box>
              </Container>
            </Box>

            {/* Comprehensive Support Ecosystem Section */}
            <Box id="ecosystem" className={classes.ecosystemSection}>
              <Container size="lg">
                <Title order={2} className={classes.ecosystemTitle}>
                  Comprehensive Support Ecosystem
                </Title>
                <SimpleGrid cols={{ base: 1, md: 3 }} spacing="xl">
                  {ECOSYSTEM_CARDS.map(({ title, body, image }) => (
                    <Box
                      component="article"
                      key={title}
                      className={classes.ecosystemCard}
                    >
                      <img
                        src={image}
                        alt=""
                        aria-hidden="true"
                        loading="lazy"
                        className={classes.ecosystemCardImg}
                      />
                      <Box className={classes.ecosystemGlass}>
                        <Title order={3} className={classes.ecosystemCardTitle}>
                          {title}
                        </Title>
                        <Text className={classes.ecosystemCardBody}>
                          {body}
                        </Text>
                      </Box>
                    </Box>
                  ))}
                </SimpleGrid>
              </Container>
            </Box>

            {/* Launch Your Career Section */}
            <Box id="career" className={classes.careerSection}>
              <Container size="lg">
                <Box className={classes.careerCard}>
                  <Box className={classes.careerContent}>
                    <Box className={classes.careerBadge}>
                      <IconWorld size={16} stroke={1.8} />
                      <span>From Top Myanmar Enterprises to Worldwide Opportunities</span>
                    </Box>

                    <Title order={2} className={classes.careerTitle}>
                      Launch Your Career <br />
                      <span className={classes.careerTitleGreen}>Locally &amp; Globally</span>
                    </Title>

                    <Text className={classes.careerText}>
                      Whether you want to build your career with leading{" "}
                      <strong>domestic Myanmar companies</strong> or step onto the world
                      stage in <strong>Japan, Asia-Pacific, and global markets</strong>, we
                      empower candidates across multiple industries with technical skills,
                      language training, and direct corporate recruitment.
                    </Text>
                  </Box>

                  <Box className={classes.careerImgWrapper}>
                    <img
                      src="/images/career.svg"
                      alt="Career Opportunities"
                      className={classes.careerImg}
                    />
                  </Box>
                </Box>
              </Container>
            </Box>

            {/* Powerful Collaboration Section */}
            <Box id="collaboration" className={classes.collabSection}>
              <Container size="lg">
                <Box className={classes.collabHeader}>
                  <Box className={classes.collabPillGroup}>
                    <span className={classes.collabPillJkt}>
                      <img src="/images/JKT-logo.jpg" alt="JKT" className={classes.collabPillLogo} />
                    </span>
                    <span className={classes.collabPillPlus}>+</span>
                    <span className={classes.collabPillHaj}>
                      <img src="/images/HAJ-logo.jpg" alt="HAJ" className={classes.collabPillLogo} />
                    </span>
                  </Box>

                  <Title order={2} className={classes.collabTitle}>
                    A Powerful Collaboration
                  </Title>

                  <Text className={classes.collabSubtitle}>
                    JKT Myanmar International Co., Ltd. aims to build a technology-based economic bridge
                    between Japan and Myanmar. We were established in collaboration with Hokkaido Arbeit
                    Johosha Co., Ltd. (HAJ) from Japan.
                  </Text>
                </Box>

                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
                  {/* JKT Card (Green Theme) */}
                  <Card className={classes.collabCardJkt}>
                    <Box>
                      <Group justify="space-between" align="center" mb="md">
                        <Box className={classes.collabLogoJkt}>
                          <img src="/images/JKT-logo.jpg" alt="JKT" className={classes.collabCardLogoImg} />
                        </Box>
                        <Badge className={classes.collabBadgeJkt} variant="light">
                          YANGON OFFSHORE &amp; LAB
                        </Badge>
                      </Group>

                      <Title order={3} className={classes.collabCardTitle}>
                        JKT Myanmar Technology Co., Ltd.
                      </Title>
                      <Text className={classes.collabCardSubtitleJkt}>
                        OFFSHORE ENGINEERING &amp; TALENT INCUBATION
                      </Text>

                      <Text className={classes.collabCardDesc}>
                        Headquartered in Kamayut, Yangon, JKT Myanmar specializes in offshore web/mobile systems, cloud operations, and AI integration for Japanese enterprises. JKT uniquely pairs live software delivery with its own accredited Japanese Language and IT Training Academies.
                      </Text>
                    </Box>

                    <Box>
                      <Divider my="lg" color="#f1f5f9" />

                      <Stack gap="sm">
                        <Group align="flex-start" wrap="nowrap" gap="sm">
                          <Box className={classes.collabCheckJkt}>
                            <IconCheck size={14} stroke={2.5} />
                          </Box>
                          <Text className={classes.collabPointText}>
                            Over 50+ successful production deployments for Japanese clients
                          </Text>
                        </Group>

                        <Group align="flex-start" wrap="nowrap" gap="sm">
                          <Box className={classes.collabCheckJkt}>
                            <IconCheck size={14} stroke={2.5} />
                          </Box>
                          <Text className={classes.collabPointText}>
                            In-house Japanese Language Academy (JLPT N5 to N1 acceleration)
                          </Text>
                        </Group>

                        <Group align="flex-start" wrap="nowrap" gap="sm">
                          <Box className={classes.collabCheckJkt}>
                            <IconCheck size={14} stroke={2.5} />
                          </Box>
                          <Text className={classes.collabPointText}>
                            Warm, healthy culture with strict adherence to fair overtime policies
                          </Text>
                        </Group>
                      </Stack>
                    </Box>
                  </Card>

                  {/* HAJ Card (Yellow Theme) */}
                  <Card className={classes.collabCardHaj}>
                    <Box>
                      <Group justify="space-between" align="center" mb="md">
                        <Box className={classes.collabLogoHaj}>
                          <img src="/images/HAJ-logo.jpg" alt="HAJ" className={classes.collabCardLogoImg} />
                        </Box>
                        <Badge className={classes.collabBadgeHaj} variant="light">
                          JAPAN PLACEMENT PARTNER
                        </Badge>
                      </Group>

                      <Title order={3} className={classes.collabCardTitle}>
                        HAJ (Hokkaido / Japan Partner)
                      </Title>
                      <Text className={classes.collabCardSubtitleHaj}>
                        DIRECT JAPAN ONSITE PLACEMENT &amp; RELOCATION SPONSOR
                      </Text>

                      <Text className={classes.collabCardDesc}>
                        HAJ connects top Japanese corporations with exceptional engineering minds from Myanmar. HAJ guarantees 100% compliant work visa processing, living support in Tokyo and across Japan, and continuous career advisory.
                      </Text>
                    </Box>

                    <Box>
                      <Divider my="lg" color="#f1f5f9" />

                      <Stack gap="sm">
                        <Group align="flex-start" wrap="nowrap" gap="sm">
                          <Box className={classes.collabCheckHaj}>
                            <IconCheck size={14} stroke={2.5} />
                          </Box>
                          <Text className={classes.collabPointText}>
                            Verified client network across Tokyo, Kanagawa, Osaka, &amp; Sapporo
                          </Text>
                        </Group>

                        <Group align="flex-start" wrap="nowrap" gap="sm">
                          <Box className={classes.collabCheckHaj}>
                            <IconCheck size={14} stroke={2.5} />
                          </Box>
                          <Text className={classes.collabPointText}>
                            Comprehensive visa sponsorship (Specialist in Humanities/International Services)
                          </Text>
                        </Group>

                        <Group align="flex-start" wrap="nowrap" gap="sm">
                          <Box className={classes.collabCheckHaj}>
                            <IconCheck size={14} stroke={2.5} />
                          </Box>
                          <Text className={classes.collabPointText}>
                            On-the-ground relocation assistance: apartment setup, bank accounts &amp; onboarding
                          </Text>
                        </Group>
                      </Stack>
                    </Box>
                  </Card>
                </SimpleGrid>
              </Container>
            </Box>

            {/* Employer Portal Section */}
            <Box id="employer" className={classes.employerSection}>
              <div className={classes.employerBgWrapper} aria-hidden="true">
                <img
                  src="/images/companies.svg"
                  alt=""
                  className={classes.employerBgImg}
                />
                <div className={classes.employerBgOverlay} />
              </div>

              <Container size="lg" className={classes.employerContainer}>
                {/* Top Badge */}
                <Box className={classes.employerBadge}>
                  <span className={classes.employerBadgeDot} />
                  <span>PARTNER WITH JKT • EMPLOYER PORTAL</span>
                </Box>

                {/* Main Heading */}
                <Title order={2} className={classes.employerTitle}>
                  Focused on a qualified workforce <br />
                  <span className={classes.employerTitleGreen}>across all fields &amp; industries.</span>
                </Title>

                {/* Subtitle */}
                <Text className={classes.employerSubtitle}>
                  Partner with <strong>JKT</strong>. Contact us directly to advertise your open positions and connect with qualified talent across diverse industries in <strong className={classes.textHighlightGreen}>Myanmar</strong> and <strong className={classes.textHighlightGold}>abroad</strong>. Whether you are a local enterprise or a multinational hiring remotely, we empower your recruitment pipeline.
                </Text>

                {/* Two Feature Cards */}
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" mb="xl">
                  <Card className={classes.employerFeatureCard}>
                    <Group gap="xs" mb="xs" align="center">
                      <Text fw={800} size="lg" c="#34d399">MM</Text>
                      <IconArrowsLeftRight size={18} color="#38bdf8" />
                      <IconWorld size={20} color="#38bdf8" />
                    </Group>
                    <Title order={3} className={classes.employerFeatureTitle}>
                      Local &amp; Global Reach
                    </Title>
                    <Text className={classes.employerFeatureDesc}>
                      Direct access to candidates in Myanmar and overseas international hubs.
                    </Text>
                  </Card>

                  <Card className={classes.employerFeatureCard}>
                    <Group gap="xs" mb="xs" align="center">
                      <Box className={classes.employerTargetIcon}>
                        <IconTarget size={18} color="#f43f5e" />
                      </Box>
                      <Text fw={800} size="lg" c="#facc15">100%</Text>
                    </Group>
                    <Title order={3} className={classes.employerFeatureTitle}>
                      Pre-Vetted Talent
                    </Title>
                    <Text className={classes.employerFeatureDesc}>
                      Technical, executive, engineering, and managerial professionals.
                    </Text>
                  </Card>
                </SimpleGrid>

                {/* Contact CTA */}
                <Box className={classes.employerContactSection}>
                  <Group gap="md" align="center">
                    <Button
                      size="md"
                      className={classes.employerContactBtn}
                      leftSection={<IconMail size={20} />}
                      onClick={() => {
                        document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      Contact JKT Direct Team
                    </Button>
                  </Group>
                </Box>
              </Container>
            </Box>

            {/* FAQ Section */}
            <Box id="faq" className={classes.faqSection}>
              <Container size="lg">
                {/* Header */}
                <Box className={classes.faqHeader}>
                  <Title order={2} className={classes.faqMainTitle}>
                    Frequently Asked Questions
                  </Title>
                  <Text className={classes.faqSubtitle}>
                    Have questions about applying, job requirements, or partnering with JKT? Find answers below.
                  </Text>
                </Box>

                {/* FAQ Accordion List - Full Width */}
                <Stack gap="sm" className={classes.faqList}>
                  {FAQS.map((faq, index) => {
                    const isOpen = openFaq === index;
                    return (
                      <Box
                        key={index}
                        className={`${classes.faqItem} ${isOpen ? classes.faqItemActive : ""}`}
                        onClick={() => setOpenFaq(isOpen ? null : index)}
                      >
                        <Group justify="space-between" align="center" wrap="nowrap" className={classes.faqQuestionHeader}>
                          <Group gap="md" align="center" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                            <Text className={classes.faqNumber}>
                              {String(index + 1).padStart(2, "0")}
                            </Text>
                            <Text className={classes.faqQuestion}>
                              {faq.question}
                            </Text>
                          </Group>

                          <ActionIcon
                            variant="subtle"
                            color="gray"
                            className={classes.faqToggleIcon}
                            aria-label={isOpen ? "Collapse answer" : "Expand answer"}
                          >
                            {isOpen ? <IconMinus size={18} /> : <IconPlus size={18} />}
                          </ActionIcon>
                        </Group>

                        {isOpen && (
                          <Box className={classes.faqAnswerWrapper}>
                            <Text className={classes.faqAnswer}>
                              {faq.answer}
                            </Text>
                          </Box>
                        )}
                      </Box>
                    );
                  })}
                </Stack>
              </Container>
            </Box>

            {/* Services */}


            {/* Latest job posts */}
            <Container id="jobs" size="lg" className={classes.section}>
              <Group justify="space-between" align="flex-end" className={classes.jobsHeader}>
                <Box>
                  <Title order={2} className={classes.ecosystemTitle} style={{ textAlign: "left", paddingBottom: 0, marginBottom: 0 }}>
                    Latest job posts
                  </Title>
                </Box>
                <Button className={classes.primaryBtn} onClick={() => navigate("/")}>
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
                              variant="outline"
                              className="badge-simple"
                              radius="sm"
                              style={{
                                backgroundColor: "#F1F5F9",
                                color: "#334155",
                                borderColor: "#E2E8F0",
                                textTransform: "none",
                                fontWeight: 500,
                                fontSize: "0.8125rem",
                                height: 26,
                                padding: "0 10px",
                              }}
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
                                c="#000000"
                                truncate="end"
                                title={cleanLocation(job.location || undefined)}
                                style={{
                                  color: "#000000",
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

                            <Group gap="xs" wrap="nowrap" style={{ overflow: "hidden", minWidth: 0 }}>
                              <IconWorld size={16} color="var(--mantine-color-dimmed)" style={{ flexShrink: 0 }} />
                              <Text
                                size="sm"
                                c="#000000"
                                truncate="end"
                                title={job.countryName || undefined}
                                style={{
                                  color: "#000000",
                                  flex: 1,
                                  minWidth: 0,
                                }}
                              >
                                {job.countryName ?? "N/A"}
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
            <Box id="contact" className={classes.contactSection}>
              <Box className={classes.contactInner}>
                {/* Left — info */}
                <Box className={classes.contactLeft}>
                  <Title order={2} className={classes.contactTitle}>
                    Contact JKT Direct Team
                  </Title>
                  <Text className={classes.contactSubtitle}>
                    Reach out and we'll get back to you within one business day.
                  </Text>

                  {/* Copy rows */}
                  <Stack gap="md" mb="lg">
                    {/* Phone */}
                    <Box className={classes.contactCopyRow}>
                      <Group gap="md" align="center" style={{ flex: 1 }}>
                        <Box className={classes.contactPhoneIconBox}>
                          <IconPhone size={20} color="#16a34a" />
                        </Box>
                        <Stack gap={2}>
                          <Text className={classes.contactLabel}>DIRECT LINE / VIBER / WHATSAPP</Text>
                          <Text className={classes.contactValue}>+95 (0) 9 789 123 456</Text>
                        </Stack>
                      </Group>
                      <Button
                        variant="subtle"
                        size="xs"
                        className={classes.contactCopyBtn}
                        onClick={() => handleCopy("+95 (0) 9 789 123 456", "phone")}
                        leftSection={copiedField === "phone" ? <IconCheck size={14} /> : <IconCopy size={14} />}
                      >
                        {copiedField === "phone" ? "Copied!" : "Copy"}
                      </Button>
                    </Box>

                    {/* Email */}
                    <Box className={classes.contactCopyRow}>
                      <Group gap="md" align="center" style={{ flex: 1 }}>
                        <Box className={classes.contactMailIconBox}>
                          <IconMail size={20} color="#16a34a" />
                        </Box>
                        <Stack gap={2}>
                          <Text className={classes.contactLabel}>CORPORATE PARTNERSHIP EMAIL</Text>
                          <Text className={classes.contactValue}>partnerships@jkt-careers.com</Text>
                        </Stack>
                      </Group>
                      <Button
                        variant="subtle"
                        size="xs"
                        className={classes.contactCopyBtn}
                        onClick={() => handleCopy("partnerships@jkt-careers.com", "email")}
                        leftSection={copiedField === "email" ? <IconCheck size={14} /> : <IconCopy size={14} />}
                      >
                        {copiedField === "email" ? "Copied!" : "Copy"}
                      </Button>
                    </Box>
                  </Stack>

                  {/* Social links */}
                  <Group gap="sm">
                    <ActionIcon
                      component="a"
                      href="https://facebook.com/jktdigitalinstitute"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={classes.contactSocialBtn}
                      aria-label="Facebook"
                      size="lg"
                    >
                      <SiFacebook size={20} />
                    </ActionIcon>
                    <ActionIcon
                      component="a"
                      href="viber://chat?number=%2B959789123456"
                      className={classes.contactSocialBtn}
                      aria-label="Viber"
                      size="lg"
                    >
                      <SiViber size={20} />
                    </ActionIcon>
                    <ActionIcon
                      component="a"
                      href="https://tiktok.com/@jktdigital"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={classes.contactSocialBtn}
                      aria-label="TikTok"
                      size="lg"
                    >
                      <SiTiktok size={20} />
                    </ActionIcon>
                  </Group>
                </Box>

                {/* Right — map */}
                <Box className={classes.contactMapWrapper}>
                  <iframe
                    src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3640.3184152607596!2d96.13519257493377!3d16.808960883982913!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x30c1ebf9ab6d4faf%3A0x9d30c147ffa1904e!2sJKT%20Digital%20Institute!5e1!3m2!1sen!2smm!4v1788161607011!5m2!1sen!2smm"
                    width="100%"
                    height="100%"
                    style={{ border: 0, display: "block", minHeight: "420px" }}
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                    title="JKT Digital Institute location"
                  />
                </Box>
              </Box>
            </Box>
          </Box>
          {/* Footer */}
          <ClientSiteFooter />

          {/* Floating Right Scroll Navigation Buttons */}
          <style>{`
            .homeFloatNavBtn {
              width: 44px;
              height: 44px;
              border-radius: 50% !important;
              background-color: #ffffff !important;
              border: 2px solid #16a34a !important;
              color: #16a34a !important;
              display: inline-flex !important;
              align-items: center !important;
              justify-content: center !important;
              box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12) !important;
              cursor: pointer !important;
              transition: all 0.2s ease !important;
            }
            .homeFloatNavBtn:hover {
              background-color: #f0fdf4 !important;
              color: #15803d !important;
              transform: translateY(-2px) !important;
              box-shadow: 0 6px 18px rgba(22, 163, 74, 0.28) !important;
            }
          `}</style>

          <Box
            style={{
              position: "fixed",
              right: 28,
              bottom: 36,
              zIndex: 1000,
              display: "flex",
              flexDirection: "column",
              gap: 10,
              alignItems: "center",
            }}
          >
            {scrollNavState === "top" && (
              <Tooltip label="Scroll down to view more" position="left" withArrow>
                <ActionIcon
                  size={44}
                  radius="xl"
                  variant="default"
                  onClick={handleScrollDown}
                  className="homeFloatNavBtn"
                  aria-label="Scroll down to view more"
                >
                  <IconChevronDown size={24} stroke={2.5} />
                </ActionIcon>
              </Tooltip>
            )}

            {scrollNavState === "middle" && (
              <>
                <Tooltip label="Scroll up" position="left" withArrow>
                  <ActionIcon
                    size={44}
                    radius="xl"
                    variant="default"
                    onClick={handleScrollUp}
                    className="homeFloatNavBtn"
                    aria-label="Scroll up"
                  >
                    <IconChevronUp size={24} stroke={2.5} />
                  </ActionIcon>
                </Tooltip>
                <Tooltip label="Scroll down" position="left" withArrow>
                  <ActionIcon
                    size={44}
                    radius="xl"
                    variant="default"
                    onClick={handleScrollDown}
                    className="homeFloatNavBtn"
                    aria-label="Scroll down"
                  >
                    <IconChevronDown size={24} stroke={2.5} />
                  </ActionIcon>
                </Tooltip>
              </>
            )}

            {scrollNavState === "bottom" && (
              <Tooltip label="Go to top" position="left" withArrow>
                <ActionIcon
                  size={44}
                  radius="xl"
                  variant="default"
                  onClick={handleScrollToTop}
                  className="homeFloatNavBtn"
                  aria-label="Go to top"
                >
                  <IconArrowUp size={24} stroke={2.5} />
                </ActionIcon>
              </Tooltip>
            )}
          </Box>
        </AppShell>
  );
}