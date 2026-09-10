import { Container, Group, Box, Text, Image, Avatar, ActionIcon } from "@mantine/core";
import { IconPencil } from "@tabler/icons-react";

interface HeaderCompany {
  name?: string;
  logo?: string;
  phoneNumber?: string;
  companyPhone?: string;
}

interface HeaderAdmin {
  username: string;
  email: string;
}

interface Props {
  company: HeaderCompany | null;
  admin: HeaderAdmin;
  onEditCompany: () => void;
  onLogout: () => void;
}

export default function AdminHeader({ company, admin, onEditCompany, onLogout }: Props) {
  const logoUrl = company?.logo
    ? company.logo.startsWith("http")
      ? company.logo
      : `http://localhost:5000${company.logo}`
    : null;

  return (
    <Box className="nav-header px-30" style={{ display: "flex", alignItems: "center" }}>
      <Container size="xl" style={{ width: "100%" }}>
        <Group justify="space-between" align="center">
          <Group gap="sm" align="center">
            {logoUrl ? (
              <Image
                src={logoUrl}
                alt={company?.name || "Company Logo"}
                w={48}
                h={48}
                fit="cover"
                radius="sm"
                style={{ border: "1px solid #CBD5E1" }}
              />
            ) : (
              <Avatar color="green" radius="sm" size={48}>
                {company?.name?.[0]?.toUpperCase() || "C"}
              </Avatar>
            )}

            <Box style={{ display: "flex", flexDirection: "column", justifyContent: "center", lineHeight: 1.2 }}>
              <Group gap={6} align="center">
                <Text className="text-h6" fw={700} c="#16A34A" style={{ lineHeight: 1.1 }}>
                  {company?.name || "N/A"}
                </Text>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="xs"
                  onClick={onEditCompany}
                  title="Edit Company Info"
                >
                  <IconPencil size={14} />
                </ActionIcon>
              </Group>
              <Text size="xs" c="dimmed" style={{ marginTop: "2px" }}>
                Phone: {company?.phoneNumber || company?.companyPhone || "N/A"}
              </Text>
            </Box>
          </Group>

          <Group gap="md" align="center">
            <Box style={{ textAlign: "right" }}>
              <Text fw={600} className="text-sm text-body">
                Logged in: <span style={{ color: "#16A34A" }}>{admin.username}</span>
              </Text>
              <Text className="text-xs" style={{ color: "var(--color-heading-secondary)" }}>
                {admin.email}
              </Text>
            </Box>
            <button type="button" className="btn-danger" onClick={onLogout}>
              Log Out
            </button>
          </Group>
        </Group>
      </Container>
    </Box>
  );
}