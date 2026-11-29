import React from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';

interface ReceiptViewerModalProps {
  receiptPath: string | null;
  title?: string;
  onClose: () => void;
}

export const ReceiptViewerModal: React.FC<ReceiptViewerModalProps> = ({
  receiptPath,
  title,
  onClose,
}) => {
  if (!receiptPath) return null;

  const isPdf = receiptPath.toLowerCase().endsWith('.pdf');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-[#0F5132] shrink-0" />
            <h3 className="font-semibold text-[#1C1917] truncate">
              {title || 'Uploaded Receipt'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={receiptPath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7E5E0] text-xs font-medium text-[#57534E] hover:bg-[#F3F1EC]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open File
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
              aria-label="Close receipt viewer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#F8F7F4] p-4 flex items-center justify-center min-h-[320px]">
          {isPdf ? (
            <iframe
              src={receiptPath}
              title={title || 'Receipt PDF'}
              className="w-full h-[70vh] rounded-xl border border-[#E7E5E0] bg-white"
            />
          ) : (
            <img
              src={receiptPath}
              alt={title || 'Receipt'}
              className="max-w-full max-h-[72vh] object-contain rounded-xl shadow-sm bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
};
