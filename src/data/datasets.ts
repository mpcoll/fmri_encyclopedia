/** Public datasets used by real-data demos: where to get them and what to cite. */
export interface Dataset {
  name: string;
  url: string;
  /** Reference ids (src/data/references.ts) to cite with the dataset. */
  cite: string[];
}

// Add an entry when the first real-data demo is written, e.g. an OpenNeuro dataset
// or one of the datasets Nilearn can download (nilearn.datasets).
export const DATASETS: Record<string, Dataset> = {};

export type DatasetId = string;
