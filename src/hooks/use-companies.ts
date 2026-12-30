import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { parseCompanies } from "@/search/csv";
import { buildIndex } from "@/search/search";

export const COMPANIES_URL = "/data/companies.csv";

async function loadCompanies() {
  const response = await fetch(COMPANIES_URL);
  if (!response.ok) throw new Error(`The company list could not be loaded (${response.status}).`);
  const companies = parseCompanies(await response.text());
  if (companies.length === 0) throw new Error("The company list is empty.");
  return companies;
}

/** Loads the CSV in the browser and builds the search index from it. */
export function useCompanies() {
  const query = useQuery({
    queryKey: ["companies"],
    queryFn: loadCompanies,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const index = useMemo(() => (query.data ? buildIndex(query.data) : null), [query.data]);
  return { index, isLoading: query.isPending, isError: query.isError, retry: query.refetch, isRetrying: query.isFetching };
}
