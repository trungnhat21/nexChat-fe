import api from "./index";
import type { LivestreamCredentials, LivestreamMessage, LivestreamSummary, LivestreamVisibility } from "../component/type/livestream";

export async function createLivestream(input: { title: string; description: string; visibility: LivestreamVisibility }) {
    return (await api.post<LivestreamCredentials>("/livestreams", input)).data;
}

export async function listActiveLivestreams() {
    return (await api.get<{ success: boolean; livestreams: LivestreamSummary[] }>("/livestreams")).data;
}

export async function getLivestream(id: string) {
    return (await api.get<{ success: boolean; livestream: LivestreamSummary }>(`/livestreams/${encodeURIComponent(id)}`)).data;
}

export async function joinLivestream(id: string) {
    return (await api.post<LivestreamCredentials>(`/livestreams/${encodeURIComponent(id)}/join`)).data;
}

export async function startLivestream(id: string) {
    return (await api.post<{ success: boolean; livestream: LivestreamSummary; archiveStatus?: "starting" | "active" | "stop_failed" | "completed" | "failed" }>(`/livestreams/${encodeURIComponent(id)}/start`)).data;
}

export async function endLivestream(id: string) {
    return (await api.post<{ success: boolean; livestream: LivestreamSummary }>(`/livestreams/${encodeURIComponent(id)}/end`)).data;
}

export async function getLivestreamChat(id: string) {
    return (await api.get<{ success: boolean; messages: LivestreamMessage[] }>(`/livestreams/${encodeURIComponent(id)}/chat`)).data;
}
