import { Button, Divider, Group, Modal, ScrollArea, Stack, Tabs, Text, ThemeIcon, Title } from '@mantine/core';

type Language = 'en' | 'mm' | 'jp';

interface Section {
  title: string;
  items: string[];
}

interface LanguageContent {
  label: string;
  htmlLang: string;
  heading: string;
  closeLabel: string;
  lineHeight: number;
  terms: Section;
  privacy: Section;
}

const CONTENT: Record<Language, LanguageContent> = {
  en: {
    label: 'English',
    htmlLang: 'en',
    heading: 'Terms & Privacy',
    closeLabel: 'Close',
    lineHeight: 1.6,
    terms: {
      title: 'Terms and Conditions',
      items: [
        'By accessing and using our website or services, you agree to follow these Terms and Conditions.',
        'You are responsible for using our services lawfully and appropriately.',
        'We reserve the right to update, modify, or discontinue our services when necessary.',
        'By continuing to use our services after changes are made, you agree to the updated terms.',
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      items: [
        'We respect your privacy and are committed to protecting your personal information.',
        'We may collect information that you provide when using our website or services and use it to provide, maintain, and improve our services.',
        'We will take reasonable measures to protect your information and will not sell your personal information to third parties.',
      ],
    },
  },

  mm: {
    label: 'မြန်မာ',
    htmlLang: 'my',
    heading: 'စည်းမျဉ်းများနှင့် ကိုယ်ရေးလုံခြုံမှု',
    closeLabel: 'ပိတ်မည်',
    lineHeight: 1.9,
    terms: {
      title: 'စည်းမျဉ်းများနှင့် စည်းကမ်းချက်များ',
      items: [
        'ကျွန်ုပ်တို့၏ ဝက်ဘ်ဆိုက် သို့မဟုတ် ဝန်ဆောင်မှုများကို အသုံးပြုခြင်းဖြင့် ဤစည်းမျဉ်းများနှင့် စည်းကမ်းချက်များကို လိုက်နာရန် သဘောတူပါသည်။',
        'ကျွန်ုပ်တို့၏ ဝန်ဆောင်မှုများကို ဥပဒေနှင့်အညီ သင့်လျော်စွာ အသုံးပြုရန် သင့်တွင် တာဝန်ရှိပါသည်။',
        'လိုအပ်သည့်အခါ ကျွန်ုပ်တို့၏ ဝန်ဆောင်မှုများကို ပြင်ဆင်ရန်၊ ပြောင်းလဲရန် သို့မဟုတ် ရပ်ဆိုင်းရန် ကျွန်ုပ်တို့တွင် အခွင့်အရေးရှိပါသည်။',
        'ပြောင်းလဲမှုများ ပြုလုပ်ပြီးနောက်တွင်လည်း ဝန်ဆောင်မှုများကို ဆက်လက်အသုံးပြုခြင်းဖြင့် ပြင်ဆင်ထားသော စည်းကမ်းချက်များကို သဘောတူပါသည်။',
      ],
    },
    privacy: {
      title: 'ကိုယ်ရေးကိုယ်တာ လုံခြုံမှု မူဝါဒ',
      items: [
        'ကျွန်ုပ်တို့သည် သင့်ကိုယ်ရေးကိုယ်တာကို လေးစားပြီး သင့်ကိုယ်ရေးအချက်အလက်များကို ကာကွယ်ရန် ကတိပြုပါသည်။',
        'ဝက်ဘ်ဆိုက် သို့မဟုတ် ဝန်ဆောင်မှုများကို အသုံးပြုရာတွင် သင်ပေးသော အချက်အလက်များကို ကျွန်ုပ်တို့ စုဆောင်းနိုင်ပြီး ဝန်ဆောင်မှုများကို ပေးအပ်ရန်၊ ထိန်းသိမ်းရန်နှင့် တိုးတက်အောင်လုပ်ရန် အသုံးပြုနိုင်ပါသည်။',
        'သင့်အချက်အလက်များကို ကာကွယ်ရန် သင့်လျော်သော အစီအမံများ ဆောင်ရွက်မည်ဖြစ်ပြီး သင့်ကိုယ်ရေးအချက်အလက်များကို တတိယလူပုဂ္ဂိုလ်များထံ ရောင်းချမည်မဟုတ်ပါ။',
      ],
    },
  },

  jp: {
    label: '日本語',
    htmlLang: 'ja',
    heading: '利用規約・プライバシー',
    closeLabel: '閉じる',
    lineHeight: 1.8,
    terms: {
      title: '利用規約',
      items: [
        '当社のウェブサイトまたはサービスにアクセスし、利用することにより、本利用規約に従うことに同意したものとみなされます。',
        'お客様は、当社のサービスを適法かつ適切に利用する責任を負います。',
        '当社は、必要に応じてサービスを更新、変更、または終了する権利を有します。',
        '変更後も当社のサービスを引き続き利用された場合、更新後の規約に同意したものとみなされます。',
      ],
    },
    privacy: {
      title: 'プライバシーポリシー',
      items: [
        '当社はお客様のプライバシーを尊重し、個人情報の保護に努めます。',
        '当社は、ウェブサイトまたはサービスの利用時にお客様が提供する情報を収集し、サービスの提供、維持、改善のために利用することがあります。',
        '当社はお客様の情報を保護するために合理的な措置を講じ、お客様の個人情報を第三者に販売することはありません。',
      ],
    },
  },
};

const LANGUAGES: Language[] = ['en', 'mm', 'jp'];

function PolicySection({ section, lineHeight }: { section: Section; lineHeight: number }) {
  return (
    <Stack gap="sm">
      <Title order={5} c="#1E293B">
        {section.title}
      </Title>

      <Stack gap="sm">
        {section.items.map((text, index) => (
          <Group key={index} gap="sm" align="flex-start" wrap="nowrap">
            <ThemeIcon
              size={24}
              radius="xl"
              variant="light"
              color="green"
              style={{ flexShrink: 0, marginTop: 2 }}
            >
              <Text size="xs" fw={700}>
                {index + 1}
              </Text>
            </ThemeIcon>

            <Text size="sm" c="#475569" style={{ lineHeight }}>
              {text}
            </Text>
          </Group>
        ))}
      </Stack>
    </Stack>
  );
}

interface TermsModalProps {
  opened: boolean;
  onClose: () => void;
}

export default function TermsModal({ opened, onClose }: TermsModalProps) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      centered
      size="lg"
      radius="md"
      title={
        <Title order={4} c="#1E293B">
          Terms & Privacy
        </Title>
      }
      styles={{
        title: { width: '100%', textAlign: 'left' },
      }}
    >
      <Tabs defaultValue="en" variant="pills" color="green" radius="xl">
        <Tabs.List grow mb="md">
          {LANGUAGES.map((code) => (
            <Tabs.Tab key={code} value={code} lang={CONTENT[code].htmlLang}>
              {CONTENT[code].label}
            </Tabs.Tab>
          ))}
        </Tabs.List>

        {LANGUAGES.map((code) => {
          const content = CONTENT[code];

          return (
            <Tabs.Panel key={code} value={code} lang={content.htmlLang}>
              <ScrollArea.Autosize mah="55vh" type="auto" offsetScrollbars>
                <Stack gap="lg" pr="xs">
                  <PolicySection section={content.terms} lineHeight={content.lineHeight} />
                  <Divider />
                  <PolicySection section={content.privacy} lineHeight={content.lineHeight} />
                </Stack>
              </ScrollArea.Autosize>

              <Group justify="flex-end" mt="lg">
                <Button color="green" radius="md" onClick={onClose}>
                  {content.closeLabel}
                </Button>
              </Group>
            </Tabs.Panel>
          );
        })}
      </Tabs>
    </Modal>
  );
}