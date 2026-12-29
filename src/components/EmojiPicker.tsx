import { QUICK_EMOJIS } from '../lib/storage';

interface EmojiPickerProps {
  selected: string[];
  onToggle: (emoji: string) => void;
}

/** Shared emoji chooser, used both before and after the check-in. */
export function EmojiPicker({ selected, onToggle }: EmojiPickerProps) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      {QUICK_EMOJIS.map((emoji) => {
        const isSelected = selected.includes(emoji);
        return (
          <button
            key={emoji}
            type="button"
            onClick={() => onToggle(emoji)}
            aria-pressed={isSelected}
            aria-label={`Emoji ${emoji}`}
            className={`w-11 h-11 rounded-xl text-xl flex items-center justify-center transition-all cursor-pointer active:scale-[0.92] ${
              isSelected
                ? 'bg-sage-soft border-2 border-sage'
                : 'bg-surface-subtle border border-transparent hover:bg-line/70'
            }`}
          >
            {emoji}
          </button>
        );
      })}
    </div>
  );
}
