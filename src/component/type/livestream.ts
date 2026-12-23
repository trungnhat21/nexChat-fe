export type LivestreamVisibility = "public" | "friends" | "private";
export type LivestreamStatus = "starting" | "live" | "ended" | "failed";
export type LivestreamSummary = {
    id: string;
    roomName: string;
    title: string;
    description: string;
    visibility: LivestreamVisibility;
    status: LivestreamStatus;
    startedAt: string | null;
    endedAt: string | null;
    createdAt: string;
    viewerCount: number;
    host: { id: string; name: string; userName: string | null; avatar: string | null };
};
export type LivestreamCredentials = {
    success: boolean;
    livestream: LivestreamSummary;
    token: string;
    expiresIn: number;
    url: string;
    identity: string;
};
export type LivestreamMessage = {
    id: string;
    content: string;
    createdAt: string;
    sender: { id: string; name: string; avatar: string | null };
};
