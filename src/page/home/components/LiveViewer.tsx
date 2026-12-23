import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { ChevronDown, Gift, Heart, Maximize2, MessageCircle, Mic, MicOff, MoreHorizontal, Pause, Pin, Send, Settings2, Share2, Smile, Sparkles, Star, ThumbsUp, UsersRound, Video, VideoOff, X } from "lucide-react";
import { Room, RoomEvent, Track } from "livekit-client";
import { HomeContext } from "../config";
import { useNotificationCenter } from "../notification-center-context";
import { endLivestream, getLivestream, getLivestreamChat, startLivestream } from "../../../axios/livestreams";
import type { LivestreamCredentials, LivestreamMessage } from "../../../component/type/livestream";

type Props = {
    session: LivestreamCredentials;
    mode: "host" | "viewer";
    cameraId?: string;
    microphoneId?: string;
    cameraEnabled?: boolean;
    microphoneEnabled?: boolean;
    onClose: () => void;
};

const coverImage = "https://www.figma.com/api/mcp/asset/642e6fdc-122a-4fde-b57c-3446ce8a4d87.png";

export default function LiveViewer({ session, mode, cameraId, microphoneId, cameraEnabled: initialCameraEnabled = true, microphoneEnabled: initialMicrophoneEnabled = true, onClose }: Props) {
    const { user } = useContext(HomeContext);
    const { socket } = useNotificationCenter();
    const videoRef = useRef<HTMLVideoElement>(null);
    const audioRef = useRef<HTMLDivElement>(null);
    const roomRef = useRef<Room | null>(null);
    const intentionalClose = useRef(false);
    const [connection, setConnection] = useState("Kết nối livestream...");
    const [error, setError] = useState("");
    const [hasVideo, setHasVideo] = useState(false);
    const [viewerCount, setViewerCount] = useState(session.livestream.viewerCount);
    const [messages, setMessages] = useState<LivestreamMessage[]>([]);
    const [chatText, setChatText] = useState("");
    const [chatError, setChatError] = useState("");
    const [cameraEnabled, setCameraEnabled] = useState(initialCameraEnabled);
    const [microphoneEnabled, setMicrophoneEnabled] = useState(initialMicrophoneEnabled);
    const [ending, setEnding] = useState(false);
    const [showInfoCard, setShowInfoCard] = useState(true);
    const [chatOpen, setChatOpen] = useState(true);
    const [hostAvatarAttempt, setHostAvatarAttempt] = useState(0);
    const [freshHostAvatar, setFreshHostAvatar] = useState<string | null>(null);
    const streamId = session.livestream.id;
    const hostName = session.livestream.host.name || user?.userName || "Người phát trực tiếp";
    const hostAvatarCandidates = (session.livestream.host.id === user?.id
        ? [user?.avatar, session.livestream.host.avatar]
        : [session.livestream.host.avatar]).filter((avatar, index, values): avatar is string => Boolean(avatar) && values.indexOf(avatar) === index);
    const hostAvatar = freshHostAvatar || hostAvatarCandidates[hostAvatarAttempt];
    const hostAvatarRefreshAttempted = useRef(false);

    async function refreshHostAvatar() {
        if (hostAvatarAttempt + 1 < hostAvatarCandidates.length) {
            setHostAvatarAttempt(index => index + 1);
            return;
        }
        if (hostAvatarRefreshAttempted.current) {
            setFreshHostAvatar(null);
            setHostAvatarAttempt(hostAvatarCandidates.length);
            return;
        }
        hostAvatarRefreshAttempted.current = true;
        try {
            const result = await getLivestream(streamId);
            const refreshedAvatar = result.livestream.host.avatar;
            if (refreshedAvatar && refreshedAvatar !== hostAvatar) {
                setFreshHostAvatar(refreshedAvatar);
                return;
            }
        } catch { /* Fall back to the host initials if the avatar cannot be refreshed. */ }
        setHostAvatarAttempt(hostAvatarCandidates.length);
    }

    const joinSocketRoom = useCallback(() => {
        if (!socket?.connected) return;
        socket.emit("livestream:join", { livestreamId: streamId }, (result: { success?: boolean }) => {
            if (!result?.success) setChatError("Bạn không còn quyền tham gia buổi phát này.");
        });
    }, [socket, streamId]);

    useEffect(() => {
        let active = true;
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        const attachTrack = (track: import("livekit-client").Track) => {
            if (track.kind === Track.Kind.Video && videoRef.current) {
                track.attach(videoRef.current);
                if (active) setHasVideo(true);
            } else if (track.kind === Track.Kind.Audio && audioRef.current) {
                const element = track.attach();
                element.autoplay = true;
                audioRef.current.appendChild(element);
            }
        };
        const detachTrack = (track: import("livekit-client").Track) => {
            track.detach().forEach(element => element.remove());
            if (track.kind === Track.Kind.Video && active) setHasVideo(false);
        };
        const onSubscribed = (track: import("livekit-client").Track) => attachTrack(track);
        const onUnsubscribed = (track: import("livekit-client").Track) => detachTrack(track);
        const onReconnecting = () => setConnection("Đang kết nối lại...");
        const onReconnected = () => setConnection(mode === "host" ? "Bạn đang phát trực tiếp" : "Đang xem trực tiếp");
        const onDisconnected = () => { if (!intentionalClose.current && active) setConnection("Mất kết nối tới livestream"); };
        const onViewerCount = (event: { livestreamId?: string; viewerCount?: number }) => {
            if (event?.livestreamId === streamId && Number.isFinite(event.viewerCount)) setViewerCount(Math.max(0, event.viewerCount!));
        };
        const onChatMessage = (event: LivestreamMessage & { livestreamId?: string }) => {
            if (event?.livestreamId !== streamId || !event.id) return;
            setMessages(current => current.some(item => item.id === event.id) ? current : [...current, event]);
        };
        const onEnded = (event: { livestreamId?: string }) => {
            if (event?.livestreamId === streamId && active) {
                setConnection("Buổi phát đã kết thúc");
                intentionalClose.current = true;
                void room.disconnect();
            }
        };

        room.on(RoomEvent.TrackSubscribed, onSubscribed);
        room.on(RoomEvent.TrackUnsubscribed, onUnsubscribed);
        room.on(RoomEvent.Reconnecting, onReconnecting);
        room.on(RoomEvent.Reconnected, onReconnected);
        room.on(RoomEvent.Disconnected, onDisconnected);
        socket?.on("connect", joinSocketRoom);
        socket?.on("livestream:viewer-count", onViewerCount);
        socket?.on("livestream:viewer-joined", onViewerCount);
        socket?.on("livestream:viewer-left", onViewerCount);
        socket?.on("livestream:chat:new", onChatMessage);
        socket?.on("livestream:ended", onEnded);

        void (async () => {
            try {
                await room.connect(session.url, session.token);
                if (!active) return;
                if (mode === "host") {
                    await room.localParticipant.setCameraEnabled(initialCameraEnabled, cameraId ? { deviceId: cameraId } : undefined);
                    await room.localParticipant.setMicrophoneEnabled(initialMicrophoneEnabled, microphoneId ? { deviceId: microphoneId } : undefined);
                    const localVideo = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
                    if (localVideo && videoRef.current) {
                        localVideo.attach(videoRef.current);
                        setHasVideo(true);
                    }
                    const started = await startLivestream(streamId);
                    if (started.archiveStatus === "failed") setError("Buổi live đã bắt đầu nhưng chưa thể lưu video phát lại. Hãy kiểm tra cấu hình Egress và MinIO.");
                    if (active) setConnection("Bạn đang phát trực tiếp");
                } else {
                    if (active) setConnection("Đang xem trực tiếp");
                    for (const participant of room.remoteParticipants.values()) {
                        for (const publication of participant.trackPublications.values()) {
                            if (publication.track) attachTrack(publication.track);
                        }
                    }
                }
                joinSocketRoom();
            } catch {
                if (!active) return;
                setError(mode === "host"
                    ? "Không thể kết nối hoặc bật camera/microphone. Hãy kiểm tra quyền thiết bị và cấu hình LiveKit."
                    : "Không thể kết nối buổi phát. Hãy thử tải lại hoặc kiểm tra mạng.");
                setConnection("Không thể kết nối");
                if (mode === "host") {
                    try { await endLivestream(streamId); } catch { /* The server will close an empty room after its grace period. */ }
                }
            }
        })();

        void getLivestreamChat(streamId).then(result => {
            if (!active) return;
            setMessages(current => {
                const combined = new Map<string, LivestreamMessage>();
                for (const message of [...result.messages, ...current]) combined.set(message.id, message);
                return [...combined.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
            });
        }).catch(() => {
            if (active) setChatError("Không tải được lịch sử trò chuyện.");
        });

        return () => {
            active = false;
            socket?.off("connect", joinSocketRoom);
            socket?.off("livestream:viewer-count", onViewerCount);
            socket?.off("livestream:viewer-joined", onViewerCount);
            socket?.off("livestream:viewer-left", onViewerCount);
            socket?.off("livestream:chat:new", onChatMessage);
            socket?.off("livestream:ended", onEnded);
            if (socket?.connected) socket.emit("livestream:leave", { livestreamId: streamId });
            room.removeAllListeners();
            void room.disconnect();
            roomRef.current = null;
        };
    }, [cameraId, initialCameraEnabled, initialMicrophoneEnabled, joinSocketRoom, microphoneId, mode, session.token, session.url, socket, streamId]);

    async function toggleCamera() {
        const next = !cameraEnabled;
        const room = roomRef.current;
        if (!room) return;
        try {
            const currentTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
            if (!next && currentTrack && videoRef.current) {
                currentTrack.detach(videoRef.current);
                setHasVideo(false);
            }

            await room.localParticipant.setCameraEnabled(next, cameraId ? { deviceId: cameraId } : undefined);

            // A host who joined with the camera off has no local track to attach
            // during room setup, so attach the newly published track here.
            if (next) {
                const cameraTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
                if (cameraTrack && videoRef.current) {
                    cameraTrack.attach(videoRef.current);
                    setHasVideo(true);
                    void videoRef.current.play().catch(() => undefined);
                }
            }
            setCameraEnabled(next);
        } catch { setError("Không thể thay đổi trạng thái camera."); }
    }

    async function toggleMicrophone() {
        const next = !microphoneEnabled;
        try {
            await roomRef.current?.localParticipant.setMicrophoneEnabled(next, microphoneId ? { deviceId: microphoneId } : undefined);
            setMicrophoneEnabled(next);
        } catch { setError("Không thể thay đổi trạng thái microphone."); }
    }

    async function closeStream() {
        if (ending) return;
        setEnding(true);
        intentionalClose.current = true;
        try {
            if (mode === "host") await endLivestream(streamId);
            await roomRef.current?.disconnect();
            if (socket?.connected) socket.emit("livestream:leave", { livestreamId: streamId });
            onClose();
        } catch {
            setError(mode === "host" ? "Không kết thúc được buổi phát. Hãy thử lại." : "Không thể rời buổi phát.");
            intentionalClose.current = false;
        } finally { setEnding(false); }
    }

    function sendChat(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const content = chatText.trim();
        if (!content || content.length > 500 || !socket?.connected) {
            if (!socket?.connected) setChatError("Mất kết nối trò chuyện. Đang chờ kết nối lại.");
            return;
        }
        setChatError("");
        socket.emit("livestream:chat:send", { livestreamId: streamId, content }, (result: { success?: boolean }) => {
            if (!result?.success) setChatError("Không gửi được bình luận. Hãy thử lại.");
            else setChatText("");
        });
    }

    return <div className="home-live-viewer" role="dialog" aria-modal="true" aria-label="Livestream">
        <div className={`home-live-viewer-shell${chatOpen ? "" : " is-chat-closed"}`}>
            <main className="home-live-watch-column">
                <section className="home-live-stage" aria-label="Video phát trực tiếp">
                    {!hasVideo && <img className="home-live-stage-cover" src={coverImage} alt="" />}
                    <video ref={videoRef} className="home-live-stage-video" autoPlay playsInline muted={mode === "host"} aria-label={`Livestream: ${session.livestream.title}`} />
                    <div className="home-live-stage-shade" />
                    <div className="home-live-stage-top">
                        <span className="home-live-badge"><i /> TRỰC TIẾP</span>
                        <span className="home-live-viewers"><UsersRound size={14} /> {viewerCount.toLocaleString("vi-VN")} người xem</span>
                    </div>
                    <div className="home-live-stage-controls">
                        <div className="home-live-stage-main-controls"><button type="button" aria-label="Tạm dừng" disabled><Pause size={17} fill="currentColor" /></button><span className="home-live-quality-label">1080p60 HD <ChevronDown size={13} /></span></div>
                        <div>{mode === "host" && <><button type="button" onClick={() => void toggleMicrophone()} aria-label={microphoneEnabled ? "Tắt microphone" : "Bật microphone"}>{microphoneEnabled ? <Mic size={17} /> : <MicOff size={17} />}</button><button type="button" onClick={() => void toggleCamera()} aria-label={cameraEnabled ? "Tắt camera" : "Bật camera"}>{cameraEnabled ? <Video size={17} /> : <VideoOff size={17} />}</button></>}{!chatOpen && <button type="button" aria-label="Mở trò chuyện trực tiếp" onClick={() => setChatOpen(true)}><MessageCircle size={17} /></button>}<button type="button" aria-label="Toàn màn hình" onClick={() => void videoRef.current?.requestFullscreen?.()}><Maximize2 size={17} /></button></div>
                    </div>
                    <div ref={audioRef} className="home-live-audio-container" />
                </section>

                <div className="home-live-stream-meta">
                    <div className="home-live-stream-tags">{session.livestream.visibility !== "private" && <span>{session.livestream.visibility === "friends" ? "Bạn bè" : "Công khai"}</span>}</div>
                    <h1>{session.livestream.title}</h1>
                    {session.livestream.description && <p>{session.livestream.description}</p>}
                    <div className="home-live-channel-row">
                        <span className="home-live-channel-avatar">{hostAvatar ? <img src={hostAvatar} alt="" onError={() => void refreshHostAvatar()} /> : hostName.trim().split(/\s+/).slice(-2).map(part => part[0]).join("").toUpperCase()}</span>
                        <span className="home-live-channel-copy"><strong>{hostName}<i>✓</i></strong><small>{mode === "host" ? "Bạn đang phát trực tiếp" : "Đang phát trực tiếp"} · {viewerCount.toLocaleString("vi-VN")} người xem</small></span>
                        {mode === "viewer" && <button type="button" className="home-live-follow" disabled>+ Theo dõi</button>}
                        <button type="button" className="home-live-star" aria-label="Ủng hộ người phát" disabled><Star size={16} /> Ủng hộ</button>
                        <button type="button" className="home-live-icon-button" aria-label="Chia sẻ" disabled><Share2 size={17} /></button>
                        <button type="button" className="home-live-icon-button" aria-label="Thêm" disabled><MoreHorizontal size={18} /></button>
                    </div>
                    {showInfoCard && <section className="home-live-info-card">
                        <span className="home-live-info-icon"><Sparkles size={17} /></span>
                        <div><strong>Thông tin buổi phát</strong><p>{session.livestream.description || "Chào mừng bạn đến với buổi trò chuyện trực tiếp trên NexChat."}</p></div>
                        <button type="button" aria-label="Đóng thông tin" onClick={() => setShowInfoCard(false)}><X size={16} /></button>
                    </section>}
                    {error && <p className="home-live-runtime-error" role="alert">{error}</p>}
                    <section className="home-live-gift-card"><Gift size={19} /><div><strong>{mode === "host" ? "Quản lý buổi phát" : "Tham gia livestream"}</strong><small>{mode === "host" ? "Camera và microphone đang được truyền qua LiveKit." : "Bạn đang xem luồng trực tiếp qua LiveKit."}</small></div><button type="button" className="home-live-end-button" onClick={() => void closeStream()} disabled={ending}>{ending ? "Đang kết thúc..." : mode === "host" ? "Kết thúc live" : "Rời livestream"}</button></section>
                </div>
            </main>

            {chatOpen && <aside className="home-live-chat-panel" aria-label="Trò chuyện trực tiếp">
                <header className="home-live-chat-header"><div><h2>Trò chuyện trực tiếp</h2><small><i /> {socket?.connected ? "Chat đang kết nối" : "Đang kết nối chat..."}</small></div><button type="button" aria-label="Bộ lọc trò chuyện" disabled><Settings2 size={17} /></button><button type="button" aria-label="Ẩn trò chuyện trực tiếp" onClick={() => setChatOpen(false)}><X size={19} /></button></header>
                <div className="home-live-chat-pinned"><Pin size={15} fill="currentColor" /><div><strong>Chào mừng đến với buổi phát trực tiếp!</strong><span>Hãy trò chuyện văn minh và cùng chia sẻ câu hỏi của bạn.</span></div></div>
                <div className="home-live-chat-messages">
                    <div className="home-live-chat-system"><span>{connection}</span></div>
                    {messages.length ? messages.map(message => <article className="home-live-comment" key={message.id}>
                        <span className="home-live-comment-avatar">{message.sender.avatar ? <img src={message.sender.avatar} alt="" /> : message.sender.name.slice(0, 1).toUpperCase()}</span>
                        <div className="home-live-comment-copy"><div><strong>{message.sender.name}</strong><time>{new Date(message.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</time></div><p>{message.content}</p></div>
                    </article>) : <p className="home-live-chat-empty">Chưa có bình luận. Hãy bắt đầu trò chuyện.</p>}
                </div>
                <div className="home-live-chat-reactions"><button type="button" aria-label="Thả tim" disabled><Heart size={19} fill="currentColor" /></button><button type="button" aria-label="Thích" disabled><ThumbsUp size={18} fill="currentColor" /></button><button type="button" aria-label="Gửi quà" disabled><Gift size={18} /></button><button type="button" aria-label="Thêm cảm xúc" disabled><Smile size={19} /></button><span>Cùng tương tác</span></div>
                <form className="home-live-chat-compose" onSubmit={sendChat}><input value={chatText} onChange={event => setChatText(event.target.value)} placeholder={socket?.connected ? "Viết bình luận..." : "Đang kết nối trò chuyện..."} aria-label="Viết bình luận" maxLength={500} disabled={!socket?.connected || connection === "Buổi phát đã kết thúc"} /><button type="button" aria-label="Biểu tượng cảm xúc" disabled><Smile size={18} /></button><button type="submit" aria-label="Gửi bình luận" disabled={!socket?.connected || !chatText.trim()}><Send size={17} fill="currentColor" /></button></form>
                {chatError && <p className="home-live-chat-error" role="alert">{chatError}</p>}
                <footer className="home-live-chat-footer"><span><UsersRound size={14} /> {viewerCount.toLocaleString("vi-VN")} người đang xem</span><button type="button" disabled>Quy tắc trò chuyện</button></footer>
            </aside>}
        </div>
    </div>;
}
