const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
async function aiRequest<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('vaishnav_access_token');
  const response = await fetch(`${API_URL}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'AI request failed');
  return body.data as T;
}

export interface EventDraft {
  title: string;
  category: string;
  description: string;
  objectives: string[];
  eventDate: string;
  startTime: string;
  endTime: string;
  registrationType: 'individual' | 'team';
  minTeamSize: number;
  maxTeamSize: number;
  suggestedDurationHours: number;
  suggestedCapacity: number;
  suggestedHall: string | null;
  suggestedVenueId: string | null;
  suggestedSchedule?: string;
  announcement?: string;
  provider?: string;
  availableHalls: Array<{
    id: string;
    name: string;
    location: string;
    capacity: number;
  }>;
}

export interface SmartEventContent {
  eventName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  participants: number;
  description: string;
  objectives: string[];
  category: string;
  tagline: string;
  provider?: string;
}

export const aiApi = {
  analyzeComplaint: (payload: { title?: string; description: string; category?: string; location?: string }) => aiRequest('/ai/complaint/analyze', { method: 'POST', body: JSON.stringify(payload) }),
  draftEvent: (payload: { topic: string; category?: string; eventDate?: string; startTime?: string; endTime?: string; capacity?: number; venueId?: string }) =>
    aiRequest<EventDraft>('/ai/event/draft', { method: 'POST', body: JSON.stringify(payload) }),
  generateSmartEventContent: (payload: { eventName: string; eventDate: string; startTime: string; endTime: string; venueId: string; participants: number }) =>
    aiRequest<SmartEventContent>('/ai/event/smart-content', { method: 'POST', body: JSON.stringify(payload) }),
  getInsights: () => aiRequest('/ai/insights'),
  createComplaint: (payload: any) => aiRequest('/ai/complaint/create', { method: 'POST', body: JSON.stringify(payload) }),
  createEvent: (payload: any) => aiRequest('/ai/event/create', { method: 'POST', body: JSON.stringify(payload) }),
  uploadEvidence: async (file: File) => {
    const token = localStorage.getItem('vaishnav_access_token');
    const form = new FormData(); form.append('file', file); form.append('bucket', 'complaint-evidence'); form.append('path', `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
    const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
    const response = await fetch(`${API_URL}/uploads`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Evidence upload failed');
    return { file_name: file.name, storage_path: body.data.path, mime_type: file.type };
  },
};
