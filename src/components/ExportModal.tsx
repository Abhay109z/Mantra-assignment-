import { Check, Copy, Download, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { copyTextToClipboard, downloadMarkdownFile } from '../lib/api';

interface ExportModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  filename: string;
  markdownContent: string;
  onClose: () => void;
}

export function ExportModal({
  open,
  title,
  subtitle,
  filename,
  markdownContent,
  onClose,
}: ExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(markdownContent);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-white border border-stone-200 rounded-lg w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-start justify-between gap-4">
          <div>
            <h2
              id="export-modal-title"
              className="text-base font-bold text-stone-950"
            >
              {title}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md cursor-pointer"
            aria-label="Close export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-amber-50/40 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-600 font-mono">{filename}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 rounded-md cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => downloadMarkdownFile(filename, markdownContent)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-950 bg-brand-yellow hover:bg-brand-yellow-hover border border-brand-yellow-hover/50 rounded-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .md</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-300 hover:bg-stone-50 rounded-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 bg-white">
          <pre className="text-xs leading-relaxed text-stone-800 font-mono whitespace-pre-wrap break-words">
            {markdownContent}
          </pre>
        </div>
      </div>
    </div>
  );
}
