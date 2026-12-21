import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Wand2 } from 'lucide-react';

/** Web Speech API (Chrome, Safari) – kiểu tối thiểu vì TypeScript chưa có sẵn. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

const getRecognition = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return window.isSecureContext ? w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null : null;
};

/**
 * Ô nói / gõ một câu để điền nhanh form. Có micro của trình duyệt thì dùng;
 * không có (vd web chạy http trong wifi) thì nhắc bấm micro trên bàn phím điện thoại.
 */
export default function VoiceInput({
  onText,
  placeholder,
  example,
}: {
  onText: (text: string) => void;
  placeholder: string;
  example: string;
}) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [err, setErr] = useState('');
  const rec = useRef<Recognition | null>(null);
  const Rec = getRecognition();

  useEffect(() => () => rec.current?.stop(), []);

  const start = () => {
    if (!Rec) return;
    setErr('');
    const r = new Rec();
    r.lang = 'vi-VN';
    r.interimResults = true;
    r.continuous = false;
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      finalText = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      setText((finalText + interim).trim());
    };
    r.onerror = (e) => setErr(e.error === 'not-allowed' ? 'Chưa cho phép dùng micro.' : 'Không nghe rõ, thử lại nhé.');
    r.onend = () => {
      setListening(false);
      if (finalText.trim()) onText(finalText.trim());
    };
    rec.current = r;
    r.start();
    setListening(true);
  };

  const apply = () => text.trim() && onText(text.trim());

  return (
    <div className="rounded-xl border-2 border-dashed border-[var(--primary)]/40 bg-white p-3">
      <div className="flex gap-2">
        {Rec && (
          <button
            type="button"
            onClick={listening ? () => rec.current?.stop() : start}
            className={`grid size-12 shrink-0 place-items-center rounded-full text-white ${listening ? 'animate-pulse bg-red-500' : 'bg-[var(--primary)]'}`}
            aria-label={listening ? 'Dừng nghe' : 'Bấm để nói'}
          >
            {listening ? <MicOff className="size-6" /> : <Mic className="size-6" />}
          </button>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder={placeholder}
          className="min-w-0 flex-1 resize-none rounded-lg border px-3 py-2 text-sm"
        />
        <button type="button" onClick={apply} className="flex shrink-0 flex-col items-center justify-center rounded-lg bg-neutral-900 px-3 text-xs font-medium text-white">
          <Wand2 className="size-4" /> Điền
        </button>
      </div>
      <p className="mt-1.5 text-xs text-neutral-500">
        {Rec ? 'Bấm micro rồi nói' : 'Bấm vào ô rồi chạm 🎤 trên bàn phím điện thoại để nói'}, ví dụ: <i>“{example}”</i>
      </p>
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
    </div>
  );
}
