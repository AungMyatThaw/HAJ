import { useEffect, useState } from "react";
import { Card, Text, Title, Button, SimpleGrid } from "@mantine/core";
import { useNavigate } from "react-router-dom";
// ...



function Jobs() {

    const navigate = useNavigate();

    const [jobs, setJobs] = useState([]);

    useEffect(() => {

        fetch("http://localhost:5000/api/jobs")
            .then(response => response.json())
            .then(data => setJobs(data))
            .catch(error => console.log(error));

    }, []);


    return (
        <div style={{ padding: "30px" }}>

            <Title order={1} mb="xl">
                Available Jobs
            </Title>


            <SimpleGrid 
                cols={3}
                spacing="lg"
            >

                {jobs.map(job => (

                    <Card 
                        key={job.id}
                        shadow="sm"
                        padding="lg"
                        radius="md"
                        withBorder
                    >

                        <Title order={3}>
                            {job.title}
                        </Title>

                 

                        <Text mt="sm">
                            Company name: {job.company}
                        </Text>


                        <Text>
                            Location: {job.location}
                        </Text>


                        <Text>
                            Salary:  ${job.salary_min} - ${job.salary_max }
                        </Text>


                        <Button mt="md" onClick={() => navigate(`/jobs/${job.id}`)}>
                            View Details
                        </Button>

                    </Card>

                ))}

            </SimpleGrid>

        </div>
    );
}

export default Jobs;