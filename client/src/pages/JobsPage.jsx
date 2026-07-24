import { useMemo, useState, useEffect } from 'react';
import { fetchJobs } from '../api/jobsApi';
import {
  AppShell,
  Group,
  Text,
  Anchor,
  Button,
  Box,
  TextInput,
  Chip,
  SimpleGrid,
  Center,
  Pagination,
  Stack,
} from '@mantine/core';
import JobCard from '../components/JobCard';


const PAGE_SIZE = 9;
const FILTERS = ['All', 'Frontend', 'Backend', 'Full-stack'];

export default function JobsPage() {
  const [allJobs, setAllJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchJobs()
      .then(setAllJobs)
      .finally(() => setLoading(false));
  }, []);

  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [page, setPage] = useState(1);

  const filteredJobs = useMemo(() => {
    return allJobs.filter((job) => {
      const matchesSearch = job.title
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      const matchesFilter =
        activeFilter === 'All' ||
        job.title.toLowerCase().includes(activeFilter.toLowerCase());
      return matchesSearch && matchesFilter;
    });
  }, [allJobs, search, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const pagedJobs = filteredJobs.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <AppShell header={{ height: 60 }} footer={{ height: 200 }} padding="md">
      {/* Header */}
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Text fw={700}>Webpage Name</Text>
          <Group gap="lg">
            <Anchor size="sm" c="dark">Home</Anchor>
            <Anchor size="sm" c="dark">About</Anchor>
            <Button variant="subtle" size="sm">Log In</Button>
            <Button variant="filled" color="dark" size="sm">Upload</Button>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Main>
        {/* Search banner */}
        <Box bg="gray.1" py="xl" px="md" style={{ borderRadius: 8 }}>
          <Group wrap="nowrap">
            <Box
              w={90}
              h={70}
              bg="pink.1"
              style={{ flexShrink: 0, borderRadius: 4 }}
            />
            <TextInput
              placeholder="Search jobs by title..."
              radius="xl"
              flex={1}
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
            />
            <Button color="yellow" radius="xl">
              Search
            </Button>
          </Group>
        </Box>

        {/* Filter pills */}
        <Group mt="md">
          {FILTERS.map((label) => (
            <Chip
              key={label}
              checked={activeFilter === label}
              onChange={() => {
                setActiveFilter(label);
                setPage(1);
              }}
              color="yellow"
            >
              {label}
            </Chip>
          ))}
        </Group>

        {/* Job count */}
        <Text size="sm" fw={600} mt="lg" mb="sm">
          Total Jobposts: {filteredJobs.length}
        </Text>

        {/* Job grid */}
        {pagedJobs.length > 0 ? (
          <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
            {pagedJobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </SimpleGrid>
        ) : (
          <Text c="dimmed" ta="center" py="xl">
            No jobs match your search.
          </Text>
        )}

        {/* Pagination */}
        <Center mt="xl">
          <Pagination
            total={totalPages}
            value={page}
            onChange={setPage}
            color="yellow"
          />
        </Center>
      </AppShell.Main>

      {/* Footer */}
      <AppShell.Footer>
        <SimpleGrid cols={3} bg="gray.2" p="lg" h="100%">
          <Stack gap={4}>
            <Text fw={700}>Webpage Name</Text>
            <Text size="xs">
              Find your future job that suits your talent and hobby.
            </Text>
          </Stack>
          <Stack align="center" gap={4}>
            <Text size="sm">Home</Text>
            <Text size="sm">About</Text>
            <Text size="sm">Upload</Text>
          </Stack>
          <Stack gap={4}>
            <Text fw={600} size="sm">View Our Partner Pages:</Text>
            <Text size="xs">www.example.com</Text>
            <Text size="xs">www.example.com</Text>
            <Text size="xs">www.example.com</Text>
          </Stack>
        </SimpleGrid>
      </AppShell.Footer>
    </AppShell>
  );
}
