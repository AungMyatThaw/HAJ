import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Card, Text, Title, Loader, Stack, Divider } from "@mantine/core";
import type { JobDetail } from "../types/job";

function JobDetails() {
  const { id } = useParams();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`http://localhost:5000/api/jobs/${id}`)
      .then(response => response.json())
      .then((data: JobDetail) => {
        setJob(data);
        setLoading(false);
      })
      .catch(error => {
        console.log(error);
        setLoading(false);
      });
  }, [id]);

  if (loading) return <Loader mt="xl" ml="xl" />;
  if (!job) return <Text mt="xl" ml="xl">Job not found.</Text>;

  return (
    <div style={{ padding: "30px" }}>
        <Title order={1} mb="sm">{job.title}</Title>

        <Text mt="sm">🏢 {job.company}</Text>
        <Text>📍 {job.location}</Text>
        <Text>💰 ${job.salary_min} - ${job.salary_max}</Text>

        <Divider my="lg" />

        <Text mb="md">{job.description}</Text>

        <Stack gap="md">
        {job.properties.map((prop) => (
            <Card key={prop.id} shadow="xs" padding="md" radius="md" withBorder>
            <Title order={4}>{prop.jobPropertyKey}</Title>
            <Text mt="xs">{prop.body}</Text>
            </Card>
        ))}
        </Stack>
    </div>
  );
}

export default JobDetails;