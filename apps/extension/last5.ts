export interface JobData extends JobMetadata {
  matchScore?: number;
  jobId?: string;
  syncedAt?: string;
}
