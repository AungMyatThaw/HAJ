import { useState, useEffect } from "react";
import { Modal, SimpleGrid, Paper, Box, Text, Group, Button } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";

interface CompanyImagePickerProps {
  opened: boolean;
  onClose: () => void;
  images: string[];
  initialSelected: string[];
  onConfirm: (selected: string[]) => void;
  maxSelectable?: number;
}

function CompanyImagePicker({
  opened,
  onClose,
  images,
  initialSelected,
  onConfirm,
  maxSelectable = 6,
}: CompanyImagePickerProps) {
  const [selected, setSelected] = useState<string[]>(initialSelected);

  useEffect(() => {
    if (opened) setSelected(initialSelected);
  }, [opened, initialSelected]);

  const toggle = (img: string) => {
    setSelected((prev) => {
      if (prev.includes(img)) return prev.filter((i) => i !== img);
      if (prev.length >= maxSelectable) return prev;
      return [...prev, img];
    });
  };

  return (
    <Modal opened={opened} onClose={onClose} title="Select from Company Photos" size="lg">
      {images.length === 0 ? (
        <Text size="sm" c="dimmed">
          No company photos yet. Upload some in Company Profile first.
        </Text>
      ) : (
        <>
          <Text size="xs" c="dimmed" mb="sm">
            {selected.length} / {maxSelectable} selected
          </Text>
          <SimpleGrid cols={3} spacing="sm">
            {images.map((img) => {
              const isSelected = selected.includes(img);
              return (
                <Paper
                  key={img}
                  withBorder
                  radius="md"
                  style={{
                    position: "relative",
                    cursor: "pointer",
                    overflow: "hidden",
                    aspectRatio: "1 / 1",
                    borderColor: isSelected ? "#16A34A" : undefined,
                    borderWidth: isSelected ? 2 : 1,
                  }}
                  onClick={() => toggle(img)}
                >
                  <img
                    src={`http://localhost:5000${img}`}
                    alt="company"
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                  {isSelected && (
                    <Box
                      style={{
                        position: "absolute",
                        top: 6,
                        right: 6,
                        backgroundColor: "#16A34A",
                        borderRadius: "50%",
                        width: 22,
                        height: 22,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <IconCheck size={14} color="white" />
                    </Box>
                  )}
                </Paper>
              );
            })}
          </SimpleGrid>
        </>
      )}

      <Group justify="flex-end" mt="lg">
        <Button className="btn-modal-cancel" radius="md" onClick={onClose}>
          Cancel
        </Button>
        <Button
          className="btn-modal-confirm"
          radius="md"
          onClick={() => {
            onConfirm(selected);
            onClose();
          }}
        >
          Confirm Selection
        </Button>
      </Group>
    </Modal>
  );
}

export default CompanyImagePicker;