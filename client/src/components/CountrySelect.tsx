import { useEffect, useState } from "react";
import { Select } from "@mantine/core";

interface CountryOption {
  code: string;
  name: string;
}

interface CountrySelectProps {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string | null;
  required?: boolean;
}

export default function CountrySelect({ id, value, onChange, error, required }: CountrySelectProps) {
  const [common, setCommon] = useState<CountryOption[]>([]);
  const [others, setOthers] = useState<CountryOption[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("http://localhost:5000/api/countries");
        if (!res.ok) return;
        const json = await res.json();
        setCommon(json.common);
        setOthers(json.others);
      } catch (err: unknown) {
        console.error("Failed to load countries", err);
      }
    };
    load();
  }, []);

  const data = [
    ...(common.length
      ? [{ group: "Common", items: common.map(c => ({ value: c.code, label: c.name })) }]
      : []),
    { group: "All countries", items: others.map(c => ({ value: c.code, label: c.name })) },
  ];

  return (
    <Select
      id={id}
      label="Country"
      placeholder="Select a country"
      data={data}
      value={value}
      onChange={onChange}
      searchable
      clearable
      required={required}
      error={error}
    />
  );
}