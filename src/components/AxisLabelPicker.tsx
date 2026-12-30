import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, X } from 'lucide-react';
import { useAppSettings } from '../utils/i18n';

export interface AxisPickerOption {
  id: string;
  label: string;
  rawName: string;
  disabled?: boolean;
  meta?: string;
}

interface AxisLabelPickerProps {
  /** Current displayed label (already reflects custom session rename) */
  label: string;
  /** Currently selected option ID */
  value: string;
  /** Available options to pick from */
  options: AxisPickerOption[];
  /** Orientation: 'y' renders a vertical clickable axis label; 'x' renders a horizontal one */
  orientation: 'x' | 'y';
  /** Accent color for the label text */
  colorClass?: string;
  /** Title shown at the top of the popover */
  pickerTitle: string;
  onSelect: (id: string) => void;
  onRename: (id: string, nextName: string) => void;
}

export function AxisLabelPicker({
  label,
  value,
  options,
  orientation,
  colorClass = 'text-[#663366]',
  pickerTitle,
  onSelect,
  onRename,
}: AxisLabelPickerProps) {
  const { t } = useAppSettings();
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingId) {
          setEditingId(null);
        } else {
          setIsOpen(false);
        }
      }
    };

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setEditingId(null);
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [isOpen, editingId]);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const startEdit = (opt: AxisPickerOption, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(opt.id);
    setEditDraft(opt.label);
  };

  const commitEdit = (id: string) => {
    const trimmed = editDraft.trim();
    if (trimmed) {
      onRename(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${
        orientation === 'y'
          ? 'flex items-center justify-center shrink-0 w-7'
          : 'inline-flex items-center justify-center'
      }`}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={t.axisPickerTitleAttr(orientation)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className={`group inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-semibold transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0076E0]/30 ${colorClass} ${
          orientation === 'y'
            ? '[writing-mode:vertical-rl] rotate-180 max-h-[210px] truncate whitespace-nowrap'
            : 'max-w-[320px] truncate whitespace-nowrap'
        }`}
      >
        <span className="truncate">{label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:opacity-100 ${
            orientation === 'y' ? 'rotate-90' : ''
          } ${isOpen ? 'opacity-100' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={pickerTitle}
          className={`absolute z-50 w-72 sm:w-80 rounded-lg border border-slate-200 bg-white shadow-lg ${
            orientation === 'y'
              ? 'left-full top-1/2 -translate-y-1/2 ml-2'
              : 'left-1/2 -translate-x-1/2 bottom-full mb-2'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
            <span className="text-xs font-semibold text-[#663366]">{pickerTitle}</span>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setIsOpen(false);
              }}
              aria-label={t.closeAxisPicker}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {options.map((opt) => {
              const isSelected = opt.id === value;
              const isEditing = editingId === opt.id;

              return (
                <li
                  key={opt.id}
                  className={`flex items-center gap-1 px-2 py-1 text-xs ${
                    isSelected ? 'bg-[#f5edf5]' : 'hover:bg-slate-50'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(opt.id);
                      }}
                      className="flex flex-1 items-center gap-1 px-1"
                    >
                      <input
                        ref={editInputRef}
                        type="text"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setEditingId(null);
                          }
                        }}
                        aria-label={t.newDisplayName}
                        className="min-w-0 flex-1 rounded border border-[#0076E0] bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0076E0]/20"
                      />
                      <button
                        type="submit"
                        aria-label={t.saveName}
                        className="rounded p-1 text-[#339933] hover:bg-[#339933]/10"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label={t.cancelRename}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onClick={() => {
                          onSelect(opt.id);
                          setIsOpen(false);
                        }}
                        className={`flex flex-1 items-center justify-between gap-2 min-w-0 rounded px-2 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                          isSelected ? 'font-semibold text-[#663366]' : 'text-slate-800'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {opt.meta && (
                            <span className="text-[11px] font-normal text-slate-400">
                              {opt.meta}
                            </span>
                          )}
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-[#E5007D]" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => startEdit(opt, e)}
                        title={t.renameTitle}
                        aria-label={t.renameAria(opt.label)}
                        className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-[#0076E0] shrink-0"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
            {t.axisRenameHint}
          </div>
        </div>
      )}
    </div>
  );
}
