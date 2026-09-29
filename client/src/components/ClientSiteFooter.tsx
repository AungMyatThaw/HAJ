import { AppShell, Anchor, Box, Container, Group, Stack, Text, Image } from "@mantine/core";
import { Link } from "react-router-dom";

function ClientSiteFooter() {
  return (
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
                The first Myanmar job-search website serving both domestic and international job markets.
              </Text>
            </Stack>

            <Stack gap="md" align="center">
              <Text fw={700}>JobPortal</Text>
              <Stack gap="xs" align="center">
                <Anchor component={Link} to="/" size="sm" c="dimmed">Home</Anchor>
                <Anchor component={Link} to="/about" size="sm" c="dimmed">About</Anchor>
                <Anchor component={Link} to="/jobs" size="sm" c="dimmed">Jobs</Anchor>
                <Text size="xs" c="dimmed" mt="md" ta="center">Contact</Text>
              </Stack>
            </Stack>

            <Stack gap="md" align="center">
              <Text fw={700}>Support</Text>
              <Stack gap="xs" align="center">
                <Anchor component={Link} to="/help" size="sm" c="dimmed">Help Center</Anchor>
                <Anchor component={Link} to="/terms" size="sm" c="dimmed">Terms of Service</Anchor>
                <Anchor component={Link} to="/privacy" size="sm" c="dimmed">Privacy Policy</Anchor>
                <Text size="xs" c="dimmed" mt="md" ta="center">
                  © 2026 JobPortal Inc. All rights reserved.
                </Text>
              </Stack>
            </Stack>
          </Group>
        </Container>
      </Box>
    </AppShell.Footer>
  );
}

export default ClientSiteFooter;