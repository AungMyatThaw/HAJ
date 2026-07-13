function JobCard({ job }) {

    return (

        <div className="job-card">

            <h2>{job.title}</h2>

            <p>
                🏢 {job.company}
            </p>

            <p>
                📍 {job.location}
            </p>

            <p>
                💰 ${job.salaryMin} - ${job.salaryMax}
            </p>

            <button>
                View Details
            </button>

        </div>

    );

}

export default JobCard;