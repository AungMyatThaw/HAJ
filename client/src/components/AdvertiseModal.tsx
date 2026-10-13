import { useState } from "react";
import {
  Modal,
  Title,
  Text,
  Badge,
  SegmentedControl,
  Button,
  Group,
  Stack,
  Box,
  Divider,
  Tooltip,
  ActionIcon,
  rem,
} from "@mantine/core";
import {
  IconPhone,
  IconMail,
  IconMapPin,
  IconCopy,
  IconCheck,
  IconBrandTelegram,
  IconBrandWhatsapp,
  IconExternalLink,
} from "@tabler/icons-react";
import { SiViber } from "@icons-pack/react-simple-icons";

type LanguageKey = "en" | "ja" | "my";

interface LanguageContent {
  label: string;
  badge: string;
  header: string;
  paragraphs: string[];
  contactsTitle: string;
  hotlineLabel: string;
  emailLabel: string;
  addressLabel: string;
  messagingLabel: string;
  copyLabel: string;
  copiedLabel: string;
}

const CONTENT: Record<LanguageKey, LanguageContent> = {
  en: {
    label: "English",
    badge: "Direct Corporate Partnership",
    header: "Advertise Your Open Positions & Partner Directly with JKT",
    paragraphs: [
      "Partnering with JKT gives you direct access to pre-screened, qualified candidates tailored to your business needs. From leading enterprises in Myanmar to global organizations across Japan, Asia-Pacific, and worldwide, you can advertise your career opportunities directly with us.",
      "For recruitment inquiries and corporate partnerships, contact our team directly via the phone hotlines and email addresses below.",
    ],
    contactsTitle: "Direct Corporate Contacts",
    hotlineLabel: "Telephone / Hotlines",
    emailLabel: "Recruitment & Partnership Email",
    addressLabel: "Head Office Address",
    messagingLabel: "Instant Direct Messaging Channels",
    copyLabel: "Copy",
    copiedLabel: "Copied!",
  },
  ja: {
    label: "日本語 (Japanese)",
    badge: "求人掲載・直接提携",
    header: "求人情報の掲載・JKTとの直接パートナーシップ",
    paragraphs: [
      "JKTとパートナーシップを結ぶことで、貴社のビジネスニーズに合わせた優秀な人材を迅速かつ的確に採用できます。ミャンマー国内の主要企業をはじめ、日本、アジア太平洋地域、そして世界各国のグローバル企業に至るまで、貴社の求人情報を直接掲載することが可能です。",
      "採用に関する詳細なお問い合わせは、下記の電話ホットラインやメールアドレスへ直接ご連絡いただくか、お問い合わせフォームより採用要件を今すぐご送信ください。",
    ],
    contactsTitle: "法人直接お問い合わせ窓口",
    hotlineLabel: "電話ホットライン",
    emailLabel: "採用・提携専用メールアドレス",
    addressLabel: "本社所在地",
    messagingLabel: "ダイレクトメッセージ (迅速対応)",
    copyLabel: "コピー",
    copiedLabel: "コピー完了!",
  },
  my: {
    label: "မြန်မာဘာသာ (Myanmar)",
    badge: "တိုက်ရိုက် လက်တွဲဆောင်ရွက်ခြင်း",
    header: "အလုပ်အကိုင် အခွင့်အလမ်းများကို ကြော်ငြာပြီး JKT နှင့် တိုက်ရိုက် လက်တွဲဆောင်ရွက်ပါ",
    paragraphs: [
      "JKT နှင့် လက်တွဲဆောင်ရွက်ခြင်းဖြင့် သင့်လုပ်ငန်း လိုအပ်ချက်နှင့် ကိုက်ညီသော ကျွမ်းကျင်လုပ်သားများကို လျင်မြန်တိကျစွာ စုဆောင်းရွေးချယ်နိုင်မည် ဖြစ်ပါသည်။ ပြည်တွင်း မြန်မာ့ထိပ်တန်း လုပ်ငန်းကြီးများမှစ၍ ဂျပန်၊ အာရှ-ပစိဖိတ်နှင့် ကမ္ဘာ့ဈေးကွက်တစ်လွှားရှိ နိုင်ငံတကာ အဖွဲ့အစည်းများအထိ သင့်အလုပ်အကိုင် အခွင့်အလမ်းများကို တိုက်ရိုက် ကြော်ငြာနိုင်ပါသည်။",
      "ဝန်ထမ်းခေါ်ယူမှုဆိုင်ရာ အသေးစိတ် အချက်အလက်များအတွက် အောက်တွင် ဖော်ပြထားသော ဖုန်းနံပါတ်များနှင့် အီးမေးလ်လိပ်စာများမှတစ်ဆင့် ကျွန်ုပ်တို့ထံ တိုက်ရိုက် ဆက်သွယ်စုံစမ်းနိုင်ပါသည်၊ သို့မဟုတ် စုံစမ်းမေးမြန်းမှု ပုံစံ (inquiry form) ကို အသုံးပြု၍ သင်အလိုရှိသော အလုပ်ခေါ်ယူမှု လိုအပ်ချက်များကို ချက်ချင်း ပေးပို့နိုင်ပါသည်။",
    ],
    contactsTitle: "တိုက်ရိုက် ဆက်သွယ်ရန် လိပ်စာများ",
    hotlineLabel: "ဆက်သွယ်ရန် ဖုန်းနံပါတ်များ",
    emailLabel: "အလုပ်ခေါ်ယူမှုနှင့် ပူးပေါင်းဆောင်ရွက်ရေး အီးမေးလ်",
    addressLabel: "ရုံးချုပ် လိပ်စာ",
    messagingLabel: "တိုက်ရိုက် မက်ဆေ့ခ်ျ ချန်နယ်များ",
    copyLabel: "ကူးယူရန်",
    copiedLabel: "ကူးယူပြီးပါပြီ!",
  },
};

interface AdvertiseModalProps {
  opened: boolean;
  onClose: () => void;
}

export default function AdvertiseModal({ opened, onClose }: AdvertiseModalProps) {
  const [lang, setLang] = useState<LanguageKey>("en");
  const [copiedType, setCopiedType] = useState<string | null>(null);

  const t = CONTENT[lang];

  const handleCopy = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => {
      setCopiedType(null);
    }, 2000);
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={720}
      radius="lg"
      padding="xl"
      centered
      title={
        <Badge
          variant="filled"
          size="md"
          radius="sm"
          style={{
            backgroundColor: "#16A34A",
            color: "#FFFFFF",
            fontWeight: 700,
          }}
        >
          {t.badge}
        </Badge>
      }
      styles={{
        header: {
          borderBottom: "1px solid #E2E8F0",
          paddingBottom: "14px",
          marginBottom: "16px",
        },
        body: {
          paddingTop: "4px",
        },
      }}
    >
      <Stack gap="lg">
        {/* Language Switcher Selector (1st: English, 2nd: Japanese, 3rd: Myanmar) */}
        <Box>
          <style>{`
            .langSegmentedControl {
              background-color: #F1F5F9 !important;
              border: 1px solid #E2E8F0 !important;
              padding: 4px !important;
            }
            .langSegmentedControl .mantine-SegmentedControl-indicator {
              background-color: #16A34A !important;
              box-shadow: 0 2px 6px rgba(22, 163, 74, 0.25) !important;
            }
            .langSegmentedControl .mantine-SegmentedControl-label {
              font-weight: 600 !important;
              font-size: 0.85rem !important;
              color: #475569 !important;
              transition: color 150ms ease !important;
            }
            .langSegmentedControl [data-active] .mantine-SegmentedControl-label,
            .langSegmentedControl .mantine-SegmentedControl-label[data-active],
            .langSegmentedControl [data-active],
            .langSegmentedControl [data-active] span,
            .langSegmentedControl input:checked + label,
            .langSegmentedControl input:checked + label span {
              color: #FFFFFF !important;
            }
          `}</style>
          <SegmentedControl
            value={lang}
            onChange={(val) => setLang(val as LanguageKey)}
            fullWidth
            radius="md"
            size="sm"
            className="langSegmentedControl"
            data={[
              { value: "en", label: "English" },
              { value: "ja", label: "日本語 (Japanese)" },
              { value: "my", label: "မြန်မာဘာသာ (Myanmar)" },
            ]}
          />
        </Box>

        {/* Header Title */}
        <Box>
          <Title
            order={2}
            size="h3"
            c="#1E293B"
            fw={800}
            style={{
              lineHeight: 1.35,
              fontSize: "1.45rem",
            }}
          >
            {t.header}
          </Title>
        </Box>

        {/* Content Paragraphs */}
        <Stack gap="sm">
          {t.paragraphs.map((p, idx) => (
            <Text
              key={idx}
              c="#475569"
              size="sm"
              style={{
                lineHeight: 1.7,
                textAlign: "justify",
                fontSize: "0.925rem",
              }}
            >
              {p}
            </Text>
          ))}
        </Stack>

        <Divider color="#E2E8F0" />

        {/* Direct Corporate Contacts (Structured List Format - No Cards) */}
        <Box>
          <Text
            fw={700}
            size="sm"
            c="#1E293B"
            mb="xs"
            style={{ letterSpacing: "0.3px", textTransform: "uppercase" }}
          >
            {t.contactsTitle}
          </Text>

          <Box
            style={{
              border: "1px solid #E2E8F0",
              borderRadius: "10px",
              backgroundColor: "#FFFFFF",
              overflow: "hidden",
            }}
          >
            {/* List Item 1: Telephone / Hotlines */}
            <Box
              p="md"
              style={{
                borderBottom: "1px solid #F1F5F9",
                transition: "background-color 0.15s ease",
              }}
            >
              <Group justify="space-between" align="center" wrap="nowrap">
                <Group gap="md" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                  <Box
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 8,
                      backgroundColor: "#DCFCE7",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#16A34A",
                      flexShrink: 0,
                    }}
                  >
                    <IconPhone size={20} />
                  </Box>
                  <Box style={{ minWidth: 0 }}>
                    <Text size="xs" fw={700} c="#64748B" mb={2}>
                      {t.hotlineLabel}
                    </Text>
                    <Text
                      component="a"
                      href="tel:+959777888123"
                      fw={700}
                      size="sm"
                      c="#0F172A"
                      style={{ textDecoration: "none" }}
                    >
                      +95 9 777 888 123
                    </Text>
                  </Box>
                </Group>

                <Tooltip
                  label={copiedType === "phone" ? t.copiedLabel : t.copyLabel}
                  withArrow
                >
                  <Button
                    variant="subtle"
                    color="gray"
                    size="xs"
                    px={10}
                    h={30}
                    leftSection={
                      copiedType === "phone" ? (
                        <IconCheck size={14} color="#16A34A" />
                      ) : (
                        <IconCopy size={14} />
                      )
                    }
                    onClick={() => handleCopy("+95 9 777 888 123", "phone")}
                  >
                    <Text
                      size="xs"
                      fw={600}
                      c={copiedType === "phone" ? "#16A34A" : "#64748B"}
                    >
                      {copiedType === "phone" ? t.copiedLabel : t.copyLabel}
                    </Text>
                  </Button>
                </Tooltip>
              </Group>
            </Box>

            {/* List Item 2: Recruitment & Partnership Email */}
            <Box
              p="md"
              style={{
                borderBottom: "1px solid #F1F5F9",
                transition: "background-color 0.15s ease",
              }}
            >
              <Group justify="space-between" align="center" wrap="nowrap">
                <Group gap="md" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                  <Box
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 8,
                      backgroundColor: "#E0F2FE",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#0284C7",
                      flexShrink: 0,
                    }}
                  >
                    <IconMail size={20} />
                  </Box>
                  <Box style={{ minWidth: 0 }}>
                    <Text size="xs" fw={700} c="#64748B" mb={2}>
                      {t.emailLabel}
                    </Text>
                    <Text
                      component="a"
                      href="mailto:corporate@jkt-myanmar.com"
                      fw={700}
                      size="sm"
                      c="#0F172A"
                      style={{ textDecoration: "none" }}
                    >
                      corporate@jkt-myanmar.com
                    </Text>
                  </Box>
                </Group>

                <Tooltip
                  label={copiedType === "email" ? t.copiedLabel : t.copyLabel}
                  withArrow
                >
                  <Button
                    variant="subtle"
                    color="gray"
                    size="xs"
                    px={10}
                    h={30}
                    leftSection={
                      copiedType === "email" ? (
                        <IconCheck size={14} color="#16A34A" />
                      ) : (
                        <IconCopy size={14} />
                      )
                    }
                    onClick={() => handleCopy("corporate@jkt-myanmar.com", "email")}
                  >
                    <Text
                      size="xs"
                      fw={600}
                      c={copiedType === "email" ? "#16A34A" : "#64748B"}
                    >
                      {copiedType === "email" ? t.copiedLabel : t.copyLabel}
                    </Text>
                  </Button>
                </Tooltip>
              </Group>
            </Box>

            {/* List Item 3: Head Office Address */}
            <Box
              p="md"
              style={{
                borderBottom: "1px solid #F1F5F9",
                transition: "background-color 0.15s ease",
              }}
            >
              <Group gap="md" wrap="nowrap">
                <Box
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 8,
                    backgroundColor: "#FEE2E2",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#EF4444",
                    flexShrink: 0,
                  }}
                >
                  <IconMapPin size={20} />
                </Box>
                <Box>
                  <Text size="xs" fw={700} c="#64748B" mb={2}>
                    {t.addressLabel}
                  </Text>
                  <Text fw={700} size="sm" c="#0F172A">
                    JKT Tower, Hledan / Kamayut Township
                  </Text>
                  <Text size="xs" c="#64748B" mt={1}>
                    Yangon Region, Myanmar (Burma)
                  </Text>
                </Box>
              </Group>
            </Box>

            {/* List Item 4: Instant Direct Messaging Channels */}
            <Box p="md">
              <Stack gap="xs">
                <Text size="xs" fw={700} c="#64748B">
                  {t.messagingLabel}
                </Text>
                <Group gap="sm" wrap="wrap">
                  <Button
                    component="a"
                    href="https://t.me/jktdigitalinstitute"
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="outline"
                    radius="md"
                    size="xs"
                    h={34}
                    style={{
                      borderColor: "#38BDF8",
                      backgroundColor: "#F0F9FF",
                      color: "#0369A1",
                      fontWeight: 600,
                    }}
                    leftSection={<IconBrandTelegram size={16} color="#0284C7" />}
                    rightSection={<IconExternalLink size={12} />}
                  >
                    Telegram Desk
                  </Button>

                  <Button
                    component="a"
                    href="viber://chat?number=%2B959789123456"
                    variant="outline"
                    radius="md"
                    size="xs"
                    h={34}
                    style={{
                      borderColor: "#A78BFA",
                      backgroundColor: "#F5F3FF",
                      color: "#6D28D9",
                      fontWeight: 600,
                    }}
                    leftSection={<SiViber size={16} color="#7C3AED" />}
                    rightSection={<IconExternalLink size={12} />}
                  >
                    Viber Corporate
                  </Button>

                  <Button
                    component="a"
                    href="https://wa.me/959789123456"
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="outline"
                    radius="md"
                    size="xs"
                    h={34}
                    style={{
                      borderColor: "#86EFAC",
                      backgroundColor: "#F0FDF4",
                      color: "#15803D",
                      fontWeight: 600,
                    }}
                    leftSection={<IconBrandWhatsapp size={16} color="#16A34A" />}
                    rightSection={<IconExternalLink size={12} />}
                  >
                    WhatsApp Business
                  </Button>
                </Group>
              </Stack>
            </Box>
          </Box>
        </Box>
      </Stack>
    </Modal>
  );
}
