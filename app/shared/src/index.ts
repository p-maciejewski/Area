export interface Service {
  id: string;
  name: string;
  description: string;
}

export function createApiClient(baseUrl: string) {
  return {
    async getServices(): Promise<Service[]> {
      const response = await fetch(`${baseUrl}`);
      if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
      }
      return response.json();
    },
  };
}