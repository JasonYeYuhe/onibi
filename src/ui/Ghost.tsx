import { t } from '../i18n';

export type GhostMood = 'calm' | 'happy' | 'worried' | 'sleepy';

export interface GhostProps {
  mood?: GhostMood;
  /** One sentence, already translated. */
  line?: string;
  /** Announce `line` when it changes (errors and notices). */
  live?: boolean;
  /** Smaller lantern and bubble, for a guide line inside a busy panel. */
  compact?: boolean;
}

/** Chōchin-obake: a paper lantern with one eye. The mood is also named in text, not by drawing alone. */
export function Ghost({ mood = 'calm', line, live = false, compact = false }: GhostProps) {
  const lid = mood === 'sleepy' ? 7 : 0;
  const pupilY = mood === 'worried' ? 32 : 30;
  return (
    <div className={`flex items-end ${compact ? 'gap-2' : 'gap-3'}`} role="group" aria-label={t('ghost.label')}>
      <svg width={compact ? 44 : 88} height={compact ? 52 : 104} viewBox="0 0 88 104" className="onibi-drift shrink-0" aria-hidden="true">
        <path d="M44 4v10M36 14h16" stroke="#e8e4d8" strokeWidth="3" strokeLinecap="round" />
        <path d="M18 24h52c6 10 8 24 4 38-3 12-8 18-8 18H22s-5-6-8-18c-4-14-2-28 4-38z" fill="#e8e4d8" opacity="0.95" />
        <path d="M22 36h44M20 52h48M22 68h44" stroke="#0b0f14" strokeOpacity="0.25" strokeWidth="2" />
        <circle cx="44" cy="40" r="11" fill="#fff" stroke="#0b0f14" strokeWidth="2" />
        <circle cx="44" cy={pupilY + 10} r="5" fill="#0b0f14" />
        {lid > 0 && <rect x="33" y="29" width="22" height={lid + 8} fill="#e8e4d8" />}
        {mood === 'happy' && <path d="M34 60q10 8 20 0" stroke="#0b0f14" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
        {mood === 'worried' && <path d="M35 64q9-6 18 0" stroke="#0b0f14" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
        <path d="M24 80l-6 16M34 80v20M44 80l1 18M54 80v20M64 80l6 16" stroke="#7fe0c8" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      </svg>
      {line && (
        <p role={live ? 'status' : undefined} className={`relative rounded-2xl border border-fire/40 bg-white/5 ${compact ? 'mb-1 px-3 py-2 text-sm' : 'mb-4 px-4 py-3 text-base'}`}>
          <span className="sr-only">{t(`ghost.mood.${mood}`)}: </span>
          {line}
        </p>
      )}
    </div>
  );
}
