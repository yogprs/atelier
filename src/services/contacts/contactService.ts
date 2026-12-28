import apiClient from "@/lib/apiClient";
import type { ApiResponse } from "@/types/general";
import type { Person } from "@/types/user";

const getPeople = async (endpoint: string): Promise<Person[]> =>
  (await apiClient.get<ApiResponse<Person[]>>(endpoint)).data ?? [];

export const getContacts = () => getPeople("/contacts");

/** Only finds a whole username or email, so nobody can list the accounts. */
export const searchPeople = (term: string) =>
  getPeople(`/users/search?q=${encodeURIComponent(term)}`);

export const getPerson = async (id: string): Promise<Person | null> =>
  (await apiClient.get<ApiResponse<Person>>(`/users/${id}`)).data ?? null;

export const addContact = (id: string) => apiClient.put(`/contacts/${id}`);
export const removeContact = (id: string) => apiClient.del(`/contacts/${id}`);

export const getBlocked = () => getPeople("/blocks");
export const blockPerson = (id: string) => apiClient.put(`/blocks/${id}`);
export const unblockPerson = (id: string) => apiClient.del(`/blocks/${id}`);
