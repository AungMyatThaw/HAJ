import { AppShell, Anchor, Box, Container, Group, Text } from "@mantine/core";
import { useNavigate, useLocation } from "react-router-dom";

function scrollToHash(hash: string) {
  const id = hash.replace("#", "");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function ClientSiteFooter() {
  const navigate = useNavigate();
  const location = useLocation();

  const isHome = location.pathname.toLowerCase() === "/home";

  const goHomeSection = (hash: string) => {
    if (isHome) {
      window.history.pushState(null, "", `/Home${hash}`);
      scrollToHash(hash);
      return;
    }

    navigate(`/Home${hash}`);
  };

  const handleGoJobs = () => {
    navigate("/");
  };

  return (
    <AppShell.Footer
      pos="static"
      style={{
        height: "auto",
        borderTop: "1px solid #E2E8F0",
      }}
    >
      <Box bg="white">
        <Container size="xl" py="xl">
          <Group justify="space-between" align="center">
            {/* Logo / Company Name */}
            <Text
              fw={800}
              size="lg"
              c="#1E293B"
              style={{
                letterSpacing: "-0.5px",
                cursor: "pointer",
              }}
              onClick={() => goHomeSection("#hero")}
            >
              Logo Name
            </Text>

            {/* Navigation */}
            <Group gap="xl">
              <Anchor
                component="button"
                size="sm"
                underline="never"
                c="#64748B"
                onClick={() => goHomeSection("#hero")}
              >
                Home
              </Anchor>

              <Anchor
                component="button"
                size="sm"
                underline="never"
                c="#64748B"
                onClick={() => goHomeSection("#about")}
              >
                About
              </Anchor>

              <Anchor
                component="button"
                size="sm"
                underline="never"
                c="#64748B"
                onClick={handleGoJobs}
              >
                Jobs
              </Anchor>

              <Anchor
                component="button"
                size="sm"
                underline="never"
                c="#64748B"
                onClick={() => goHomeSection("#contact")}
              >
                Contact
              </Anchor>
            </Group>
          </Group>

          <Text
            size="xs"
            c="dimmed"
            ta="center"
            mt="xl"
          >
            © {new Date().getFullYear()} Logo Name. All rights reserved.
          </Text>
        </Container>
      </Box>
    </AppShell.Footer>
  );
}