import { useState } from "react";
import { AppShell, Anchor, Box, Container, Group, Text, ActionIcon, Stack } from "@mantine/core";
import { useNavigate, useLocation } from "react-router-dom";
import {
  SiFacebook,
  SiViber,
  SiTiktok,
} from "@icons-pack/react-simple-icons";
import AdvertiseModal from "./AdvertiseModal";

function scrollToHash(hash: string) {
  const id = hash.replace("#", "");
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

export default function ClientSiteFooter() {
  const navigate = useNavigate();
  const location = useLocation();
  const [advertiseModalOpen, setAdvertiseModalOpen] = useState(false);

  const isHome = location.pathname === "/" || location.pathname.toLowerCase() === "/home";

  const goHomeSection = (hash: string) => {
    if (isHome) {
      window.history.pushState(null, "", `${location.pathname === "/" ? "" : location.pathname}${hash}`);
      scrollToHash(hash);
      return;
    }

    navigate(`/${hash}`);
  };

  const handleAdvertiseClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setAdvertiseModalOpen(true);
  };


  return (
    <AppShell.Footer
      pos="static"
      style={{
        height: "auto",
        borderTop: "none",
      }}
    >
      <style>{`
        .footerSocialBtn,
        .mantine-ActionIcon-root.footerSocialBtn {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background-color: transparent !important;
          background: transparent !important;
          border: 1px solid #ffffff !important;
          color: #ffffff !important;
          transition: all 0.2s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        .footerSocialBtn:hover,
        .mantine-ActionIcon-root.footerSocialBtn:hover {
          background-color: #ffffff !important;
          background: #ffffff !important;
          color: #16a34a !important;
          border-color: #ffffff !important;
          transform: translateY(-2px);
          box-shadow: none !important;
        }
        .footerSocialBtn svg,
        .mantine-ActionIcon-root.footerSocialBtn svg {
          color: inherit !important;
          fill: currentColor !important;
          transition: color 0.2s ease, fill 0.2s ease;
        }
        .footerSocialBtn:hover svg,
        .mantine-ActionIcon-root.footerSocialBtn:hover svg {
          color: #16a34a !important;
          fill: #16a34a !important;
        }
        .footerNavLink {
          height: 38px;
          padding: 0 16px;
          border-radius: 10px;
          background-color: transparent !important;
          background: transparent !important;
          border: 1px solid #ffffff !important;
          color: #ffffff !important;
          font-size: 0.85rem;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          transition: all 0.2s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          line-height: 1;
          font-family: inherit;
          box-shadow: none !important;
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
        }
        .footerNavLink:hover {
          background-color: #ffffff !important;
          background: #ffffff !important;
          color: #16a34a !important;
          border-color: #ffffff !important;
          transform: translateY(-2px);
          box-shadow: none !important;
        }
      `}</style>

      {/* Main green footer area */}
      <Box style={{ backgroundColor: "#16a34a", paddingBlock: "15px" }}>
        <Container size="xl">
          <Group justify="space-between" align="center" gap="md" wrap="wrap">
            {/* Left: Logo only */}
            <Text
              fw={800}
              size="lg"
              c="#FFFFFF"
              style={{
                letterSpacing: "-0.5px",
                cursor: "pointer",
              }}
              onClick={() => goHomeSection("#hero")}
            >
              Logo Name
            </Text>

            {/* Right: Advertise button (at Gmail icon place) & Social Icons */}
            <Group gap="sm" align="center">
              <button
                type="button"
                className="footerNavLink"
                onClick={handleAdvertiseClick}
              >
                Advertise with Us
              </button>
              <ActionIcon
                component="a"
                href="https://facebook.com/jktdigitalinstitute"
                target="_blank"
                rel="noopener noreferrer"
                className="footerSocialBtn"
                aria-label="Facebook"
                size="lg"
              >
                <SiFacebook size={18} />
              </ActionIcon>
              <ActionIcon
                component="a"
                href="viber://chat?number=%2B959789123456"
                className="footerSocialBtn"
                aria-label="Viber"
                size="lg"
              >
                <SiViber size={18} />
              </ActionIcon>
              <ActionIcon
                component="a"
                href="https://tiktok.com/@jktdigital"
                target="_blank"
                rel="noopener noreferrer"
                className="footerSocialBtn"
                aria-label="TikTok"
                size="lg"
              >
                <SiTiktok size={18} />
              </ActionIcon>
            </Group>
          </Group>
        </Container>
      </Box>

      {/* Copyright strip */}
      <Box style={{ backgroundColor: "#11823b", paddingBlock: "6px" }}>
        <Container size="xl">
          <Text
            size="xs"
            c="rgba(255, 255, 255, 0.85)"
            ta="center"
          >
            © {new Date().getFullYear()} Logo Name. All rights reserved.
          </Text>
        </Container>
      </Box>

      {/* Corporate Advertise Modal */}
      <AdvertiseModal
        opened={advertiseModalOpen}
        onClose={() => setAdvertiseModalOpen(false)}
      />
    </AppShell.Footer>
  );
}