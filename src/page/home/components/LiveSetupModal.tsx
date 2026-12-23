import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ChevronDown, Mic, MicOff, Radio, Video, VideoOff } from "lucide-react";
import Modal from "../../../component/UI/Modal/Modal";
import type { LivestreamVisibility } from "../../../component/type/livestream";

type Props = {
    isOpen: boolean;
    onClose: () => void;
    onStart: (draft: { title: string; description: string; visibility: LivestreamVisibility; cameraId: string; microphoneId: string; cameraEnabled: boolean; microphoneEnabled: boolean }) => Promise<void>;
};

export default function LiveSetupModal({ isOpen, onClose, onStart }: Props) {
    const [title, setTitle] = useState("");
    const [titleError, setTitleError] = useState("");
    const [description, setDescription] = useState("");
    const [category, setCategory] = useState("Công nghệ & AI");
    const [audience, setAudience] = useState<LivestreamVisibility>("public");
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [cameraId, setCameraId] = useState("");
    const [microphoneId, setMicrophoneId] = useState("");
    const [cameraEnabled, setCameraEnabled] = useState(true);
    const [microphoneEnabled, setMicrophoneEnabled] = useState(true);
    const [previewError, setPreviewError] = useState("");
    const [starting, setStarting] = useState(false);
    const [startError, setStartError] = useState("");
    const previewRef = useRef<HTMLVideoElement>(null);
    const titleInputRef = useRef<HTMLInputElement>(null);
    const previewRequest = useRef(0);
    const previewAttempted = useRef(false);

    useEffect(() => {
        if (previewRef.current) previewRef.current.srcObject = stream;
    }, [stream, isOpen, cameraEnabled]);

    useEffect(() => () => stream?.getTracks().forEach(track => track.stop()), [stream]);
    useEffect(() => () => { previewRequest.current += 1; }, []);

    const startPreview = useCallback(async () => {
        const requestId = ++previewRequest.current;
        setPreviewError("");
        if (!navigator.mediaDevices?.getUserMedia) {
            setPreviewError("Trình duyệt không hỗ trợ truy cập camera. Hãy mở NexChat bằng HTTPS hoặc localhost.");
            return;
        }
        try {
            const nextStream = await navigator.mediaDevices.getUserMedia({
                video: cameraId ? { deviceId: { exact: cameraId } } : true,
                audio: microphoneId ? { deviceId: { exact: microphoneId } } : true,
            });
            if (requestId !== previewRequest.current || !isOpen) {
                nextStream.getTracks().forEach(track => track.stop());
                return;
            }
            stream?.getTracks().forEach(track => track.stop());
            setStream(nextStream);
            setCameraEnabled(nextStream.getVideoTracks().some(track => track.enabled));
            setMicrophoneEnabled(nextStream.getAudioTracks().some(track => track.enabled));
            setCameraId(nextStream.getVideoTracks()[0]?.getSettings().deviceId ?? "");
            setMicrophoneId(nextStream.getAudioTracks()[0]?.getSettings().deviceId ?? "");
        } catch {
            if (requestId === previewRequest.current && isOpen) {
                setPreviewError("Không mở được camera hoặc microphone. Kiểm tra quyền truy cập của trình duyệt rồi thử lại.");
            }
        }
    }, [cameraId, isOpen, microphoneId, stream]);

    useEffect(() => {
        if (!isOpen) {
            previewAttempted.current = false;
            return;
        }
        if (!stream && !previewAttempted.current) {
            previewAttempted.current = true;
            void startPreview();
        }
    }, [isOpen, startPreview, stream]);

    function stopPreview() {
        previewRequest.current += 1;
        stream?.getTracks().forEach(track => track.stop());
        setStream(null);
        setCameraEnabled(true);
        setMicrophoneEnabled(true);
    }

    function closeModal() {
        if (starting) return;
        setTitle("");
        setTitleError("");
        setStartError("");
        stopPreview();
        onClose();
    }

    function toggleCamera() {
        const enabled = !cameraEnabled;
        stream?.getVideoTracks().forEach(track => { track.enabled = enabled; });
        setCameraEnabled(enabled);
    }

    function toggleMicrophone() {
        const enabled = !microphoneEnabled;
        stream?.getAudioTracks().forEach(track => { track.enabled = enabled; });
        setMicrophoneEnabled(enabled);
    }

    function retryPreview() {
        previewAttempted.current = true;
        void startPreview();
    }

    async function submitStart(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (starting) return;
        if (!title.trim()) {
            setTitleError("Vui lòng nhập tiêu đề buổi phát sóng");
            titleInputRef.current?.focus();
            return;
        }
        setTitleError("");
        if (!stream) {
            setStartError(previewError || "Cần cấp quyền camera và microphone để bắt đầu phát trực tiếp");
            return;
        }
        setStarting(true);
        setStartError("");
        try {
            await onStart({ title: title.trim(), description: description.trim(), visibility: audience, cameraId, microphoneId, cameraEnabled, microphoneEnabled });
            setStarting(false);
            setTitle("");
            setTitleError("");
            setStartError("");
            stopPreview();
            onClose();
        } catch {
            setStartError("Không thể bắt đầu livestream. Hãy kiểm tra kết nối và thử lại.");
        } finally {
            setStarting(false);
        }
    }

    return <Modal
        isOpen={isOpen}
        onClose={closeModal}
        closeOnBackdrop
        size="xl"
        className="home-live-setup-dialog"
        backdropClassName="home-live-setup-backdrop"
        bodyClassName="home-live-setup-body"
        title={<div className="home-live-setup-title">
            <span className="home-live-setup-title-icon"><Radio size={20} /></span>
            <span className="home-live-setup-title-copy">
                <span className="home-live-setup-title-line"><strong>Thiết lập buổi phát trực tiếp</strong></span>
                <small>Kiểm tra âm thanh, camera và hoàn tất nội dung trước khi phát</small>
            </span>
        </div>}
        footer={<div className="home-live-setup-footer">
            <div className="home-live-footer-actions">
                <button type="button" className="home-live-cancel" onClick={closeModal} disabled={starting}>Hủy bỏ</button>
                <button type="submit" form="home-live-setup-form" className="home-live-start" disabled={starting}><i /><span>{starting ? "Đang khởi tạo…" : "Bắt đầu phát trực tiếp"}</span><span aria-hidden="true">→</span></button>
            </div>
        </div>}
    >
        <form id="home-live-setup-form" className="home-live-setup-form" onSubmit={submitStart}>
            <div className="home-live-setup-grid">
                {startError && <p className="home-live-preview-error" role="alert">{startError}</p>}
                <section className="home-live-hardware" aria-label="Xem trước camera và thiết bị">
                    <div className="home-live-subheading"><span><Camera size={14} /> XEM TRƯỚC CAMERA</span></div>
                    <div className="home-live-preview-frame">
                        {stream && cameraEnabled
                            ? <video ref={previewRef} autoPlay muted playsInline aria-label="Xem trước camera" />
                            : <div className="home-live-preview-placeholder"><Camera size={34} /><span>{stream ? "Camera đang tắt" : "Bản xem trước camera"}</span><small>{stream ? "Bật camera để tiếp tục xem trước." : "Đang mở bản xem trước camera và microphone…"}</small></div>}
                        <span className="home-live-camera-badge"><i /> Camera Preview</span>
                        <div className="home-live-preview-controls">
                            <div>
                                <button type="button" aria-label={microphoneEnabled ? "Tắt microphone" : "Bật microphone"} aria-pressed={microphoneEnabled} onClick={toggleMicrophone}>{microphoneEnabled ? <Mic size={15} /> : <MicOff size={15} />}</button>
                                <button type="button" aria-label={cameraEnabled ? "Tắt camera" : "Bật camera"} aria-pressed={cameraEnabled} onClick={toggleCamera}>{cameraEnabled ? <Video size={15} /> : <VideoOff size={15} />}</button>
                            </div>
                        </div>
                    </div>
                    {previewError && <p className="home-live-preview-error" role="alert">{previewError} <button type="button" onClick={retryPreview}>Thử lại</button></p>}
                </section>

                <section className="home-live-content-settings" aria-label="Nội dung và thiết lập phát sóng">
                    <div className="home-live-subheading"><span><Radio size={14} /> NỘI DUNG &amp; THIẾT LẬP PHÁT SÓNG</span></div>
                    <label className="home-live-setup-field"><span>Tiêu đề buổi phát sóng</span><input ref={titleInputRef} value={title} onChange={event => { setTitle(event.target.value); if (event.target.value.trim()) setTitleError(""); }} maxLength={120} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? "home-live-title-error" : undefined} placeholder="Ví dụ: Trải nghiệm công nghệ mới cùng NexChat" />{titleError && <small id="home-live-title-error" className="home-live-title-error" role="alert">{titleError}</small>}</label>
                    <label className="home-live-setup-field"><span>Mô tả buổi phát &amp; nội dung</span><textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={1000} rows={4} placeholder="Chia sẻ chủ đề và nội dung buổi phát với người xem…" /></label>
                    <div className="home-live-select-row">
                        <label className="home-live-setup-field"><span>Chuyên mục chính</span><span className="home-live-select-wrap"><select value={category} onChange={event => setCategory(event.target.value)}><option>Công nghệ &amp; AI</option><option>Giải trí</option><option>Âm nhạc</option><option>Trò chuyện</option><option>Giáo dục</option></select><ChevronDown size={15} /></span></label>
                        <label className="home-live-setup-field"><span>Đối tượng người xem</span><span className="home-live-select-wrap"><select value={audience} onChange={event => setAudience(event.target.value as LivestreamVisibility)}><option value="public">Công khai</option><option value="friends">Bạn bè</option><option value="private">Chỉ mình tôi</option></select><ChevronDown size={15} /></span></label>
                    </div>
                </section>
            </div>
        </form>
    </Modal>;
}
