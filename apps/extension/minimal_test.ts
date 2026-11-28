export interface JobMetadata {
  url: string;
  title: string;
}

export interface JobData extends JobMetadata {
  matchScore?: number;
}
