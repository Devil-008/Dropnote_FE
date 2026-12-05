import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { SplitFlapText } from './SplitFlapText';

interface FaqItem {
  question: string;
  answer: string;
}

const FAQS: FaqItem[] = [
  {
    question: 'What is DropNote (dropnote.tech) and who developed it?',
    answer:
      'DropNote (dropnote.tech) is an instant, zero-account ephemeral workspace developed by Devil-008 (https://github.com/Devil-008). It combines four real-time tools: up to 5 GB ephemeral file sharing with optional AES-256 E2EE & QR codes, WebSocket collaborative notepads, an instant collaborative whiteboard with PNG/SVG export, and P2P WebRTC screen sharing with interactive voice, host moderation, annotations, and 60-minute browser recording.',
  },
  {
    question: 'How long do shared files remain available?',
    answer:
      'Every uploaded file is strictly ephemeral and automatically expires after 10 minutes—or immediately after it is downloaded—whichever happens first. Expired files and QR codes are permanently purged from storage, and the sender receives a real-time delivery confirmation.',
  },
  {
    question: 'What is the maximum file size I can upload?',
    answer:
      'You can upload files up to 1 GB via 5 MB chunks directly to the ephemeral vault—and files over 1 GB up to 5 GB seamlessly stream straight to presigned Cloudflare R2 multipart storage (with optional client-side AES-256 E2EE) so the server stays fast and auto-purges immediately after download or expiration.',
  },
  {
    question: 'Do I need to create an account or sign in?',
    answer:
      'No. DropNote requires zero registration. Just drop a file to generate a 6-digit share code and QR code, open a 6-digit live notepad room, or start a P2P screen share session and share the direct URL.',
  },
  {
    question: 'Can I protect sensitive files with a password?',
    answer:
      'Yes. Before uploading, you can set an optional passcode. Your password is hashed with bcrypt on the server, and recipients cannot download the file without entering the matching passcode.',
  },
  {
    question: 'How does the Real-time Notepad sync work?',
    answer:
      'Live Notepads use WebSockets (Socket.IO) to broadcast edits instantaneously to everyone inside the same 6-digit room, complete with active collaborator presence avatars, rich-text formatting tools, and direct link sharing. If closed without deleting, rooms automatically expire 30 minutes after everyone leaves.',
  },
  {
    question: 'How does the Collaborative Whiteboard (/board) work?',
    answer:
      'Open a 6-digit Whiteboard room (optionally locked with a passcode) to draw freehand strokes, shapes, arrows, editable sticky notes, and text boxes in real time with live collaborator cursors. Boards persist across refreshes while open, recover seamlessly from brief network drops, expire automatically 30 minutes after everyone leaves, and export to PNG or SVG in one click.',
  },
  {
    question: 'How does P2P Screen Sharing, Voice & 60-Min Recording work?',
    answer:
      'DropNote Screen Share connects presenters and viewers directly via WebRTC peer-to-peer streams using a 6-digit room code or direct URL—putting zero video load on the server. Participants can talk using built-in WebRTC room voice (with host Mute, Allow Unmute, and Mute All moderation), annotate live over the screen, and record 45–60 minute sessions 100% locally in the browser.',
  },
  {
    question: 'Are uploaded files scanned for security?',
    answer:
      'Yes. Finalized uploads generate SHA-256 checksums for integrity and integrate with ClamAV malware scanning to ensure clean, verified downloads.',
  },
];

export const FaqSection = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faqs" className="max-w-4xl mx-auto px-4 sm:px-6 pt-20 pb-8 scroll-mt-24">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.5 }}
        className="text-center mb-10"
      >
        <div className="mb-4 flex justify-center">
          <SplitFlapText
            text="Frequently Asked Questions"
            // icon={<HelpCircle className="w-3.5 h-3.5" />}
          />
        </div>
        <h2 className="text-3xl sm:text-4xl font-display font-bold text-ink-primary">
          Everything You Need to Know
        </h2>
        <p className="text-sm sm:text-base text-ink-muted mt-3 max-w-2xl mx-auto">
          Quick answers about ephemeral expiration, real-time transfer speeds, passcodes, and collaborative rooms.
        </p>
      </motion.div>

      <div className="space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <motion.div
              key={item.question}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.35, delay: idx * 0.04 }}
              className="glass-card rounded-2xl overflow-hidden"
            >
              <button
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-glass-white transition-colors"
              >
                <span className="font-display font-semibold text-base sm:text-lg text-ink-primary">
                  {item.question}
                </span>
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={{ duration: 0.22 }}
                  className="w-8 h-8 rounded-full bg-surface-muted flex items-center justify-center text-ink-secondary flex-shrink-0"
                >
                  <ChevronDown className="w-4 h-4" />
                </motion.span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.24, ease: 'easeInOut' }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 sm:px-6 pb-5 pt-1 text-sm sm:text-base text-ink-muted leading-relaxed border-t border-glass-border/60">
                      {item.answer}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
};
