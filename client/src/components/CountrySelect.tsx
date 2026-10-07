import { useMemo } from "react";
import { Select } from "@mantine/core";
import type { CountryRow } from "../types/job";

// Countries shown at the top of the list because most jobs are in these two.
const PINNED_CODES = ["MM", "JP"];

interface CountrySelectProps {
  countries: CountryRow[];                 // the list from GET /api/jobs/countries
  value: string | null;                    // selected country CODE, e.g. "JP"
  onChange: (code: string | null) => void; // gives back the CODE (or null when cleared)
  id?: string;                             // lets the form scroll to this field on error
  label?: string;
  required?: boolean;
  error?: string | null;
}

export default function CountrySelect({
  countries,
  value,
  onChange,
  id,
  label = "Country",
  required = false,
  error,
}: CountrySelectProps) {
  // Build the grouped options once per countries change, not on every render.
  const data = useMemo(() => {
    const toOption = (c: CountryRow) => ({ value: c.code, label: c.name });

    const pinned = PINNED_CODES
      .map((code) => countries.find((c) => c.code === code))
      .filter((c): c is CountryRow => !!c)
      .map(toOption);

    // Pinned countries must NOT appear again here: Mantine's Select throws on
    // duplicate option values.
    const others = countries
      .filter((c) => !PINNED_CODES.includes(c.code))
      .map(toOption);

    return [
      { group: "Common", items: pinned },
      { group: "All countries", items: others },
    ];
  }, [countries]);

  return (
    <Select
      id={id}
      label={label}
      placeholder="Select a country"
      data={data}
      value={value}
      onChange={onChange}
      searchable
      clearable
      required={required}
      error={error}
      radius="md"
      nothingFoundMessage="No country found"
    />
  );
}